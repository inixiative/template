/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { hashKey, useQuery } from '@tanstack/react-query';
import { RENDER_WARNING_CODE } from '@template/email/preflight/renderWarningCode';
import type { EmailTemplatePreview } from '@template/sdk';
import { useDebounce } from '@template/ui/hooks/useDebounce';
import { describeError } from '@template/ui/lib/describeError';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringContextKey } from '@template/ui/lib/email/emailAuthoringContextKey';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';
import type { EmailTemplateDraft } from '@template/ui/lib/email/emailTemplateDraft';
import { groupPreflightFindings } from '@template/ui/lib/email/groupPreflightFindings';
import type { PreflightReport } from '@template/ui/lib/email/preflightReportTypes';
import { useEffect, useMemo, useState } from 'react';

const PREVIEW_DEBOUNCE_MS = 600;

type UseEmailTemplatePreviewArgs = {
  context: EmailAuthoringContext;
  draft: EmailTemplateDraft;
  enabled: boolean;
  resetKey: string;
};

type LastGoodPreview = { scope: string; preview: EmailTemplatePreview };

const preflightReportOf = (preview: EmailTemplatePreview): PreflightReport => ({
  groups: groupPreflightFindings(preview.findings),
  summary: preview.summary,
  renderWarningCount: preview.findings.filter((finding) => finding.code === RENDER_WARNING_CODE)
    .length,
});

const preflightStatus = (report: PreflightReport | null, pending: boolean, failed: boolean) => {
  if (pending) return 'pending';
  if (failed) return 'failed';
  if (!report) return 'unchecked';
  if (report.summary.errors) return 'blocked';
  return report.summary.warnings ? 'warnings' : 'ready';
};

export const useEmailTemplatePreview = ({
  context,
  draft,
  enabled,
  resetKey,
}: UseEmailTemplatePreviewArgs) => {
  const { mjml, subject, slug, locale, kind } = draft;
  const scope = hashKey([...emailAuthoringContextKey(context), resetKey]);
  const snapshot = useMemo(
    () => ({
      scope,
      body: { mjml, subject: subject || undefined, slug: slug || undefined, locale, kind },
    }),
    [scope, mjml, subject, slug, locale, kind],
  );
  const debounced = useDebounce(snapshot, PREVIEW_DEBOUNCE_MS);
  const isSwitchingDrafts = debounced.scope !== scope;
  const { body } = isSwitchingDrafts ? snapshot : debounced;
  const canRender = enabled && !isSwitchingDrafts && body.mjml.trim().length > 0;

  const query = useQuery({
    queryKey: ['email-template-preview', scope, body],
    queryFn: async (): Promise<EmailTemplatePreview> => {
      const { data } = await emailAuthoringQueries(context).preview({ body });
      return data;
    },
    enabled: canRender,
    retry: false,
    staleTime: 30_000,
    gcTime: 30_000,
  });

  const [lastGood, setLastGood] = useState<LastGoodPreview | null>(null);
  useEffect(() => {
    if (canRender && query.data) setLastGood({ scope, preview: query.data });
  }, [query.data, canRender, scope]);

  const current = query.data ?? (lastGood?.scope === scope ? lastGood.preview : null);
  const shown = canRender ? current : null;
  const report = useMemo(() => (shown ? preflightReportOf(shown) : null), [shown]);

  return {
    preflightStatus: preflightStatus(
      report,
      enabled && (snapshot !== debounced || query.isFetching || (canRender && query.isPending)),
      canRender && query.isError,
    ),
    html: shown?.html ?? null,
    subject: shown?.subject ?? null,
    previewText: shown?.previewText ?? null,
    report,
    isStale: shown !== null && (shown !== query.data || snapshot !== debounced),
    isRendering: query.isFetching || isSwitchingDrafts,
    errorMessage: canRender && query.isError ? describeError(query.error).message : null,
    refresh: () => (canRender ? query.refetch() : undefined),
  };
};
