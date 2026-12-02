/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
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

type LastGoodPreview = { resetKey: string; preview: EmailTemplatePreview };

const preflightReportOf = (preview: EmailTemplatePreview): PreflightReport => ({
  groups: groupPreflightFindings(preview.findings),
  summary: preview.summary,
  renderWarningCount: preview.findings.filter((finding) => finding.code === RENDER_WARNING_CODE)
    .length,
});

export const useEmailTemplatePreview = ({
  context,
  draft,
  enabled,
  resetKey,
}: UseEmailTemplatePreviewArgs) => {
  const { slug, locale, kind } = draft;
  const debouncedMjml = useDebounce(draft.mjml, PREVIEW_DEBOUNCE_MS);
  const debouncedSubject = useDebounce(draft.subject, PREVIEW_DEBOUNCE_MS);
  const debouncedResetKey = useDebounce(resetKey, PREVIEW_DEBOUNCE_MS);
  const isSwitchingDrafts = debouncedResetKey !== resetKey;

  const query = useQuery({
    queryKey: [
      'email-template-preview',
      ...emailAuthoringContextKey(context),
      debouncedMjml,
      debouncedSubject ?? '',
      slug ?? '',
      locale ?? '',
      kind ?? '',
    ],
    queryFn: async (): Promise<EmailTemplatePreview> => {
      const { data } = await emailAuthoringQueries(context).preview({
        body: {
          mjml: debouncedMjml,
          subject: debouncedSubject || undefined,
          slug: slug || undefined,
          locale,
          kind,
        },
      });
      return data;
    },
    enabled: enabled && debouncedMjml.trim().length > 0,
    retry: false,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 30_000,
  });

  const [lastGood, setLastGood] = useState<LastGoodPreview | null>(null);
  useEffect(() => {
    if (!query.data || query.isPlaceholderData || debouncedResetKey !== resetKey) return;
    setLastGood({ resetKey, preview: query.data });
  }, [query.data, query.isPlaceholderData, debouncedResetKey, resetKey]);

  const settled = query.data && !query.isPlaceholderData ? query.data : null;
  const current = settled ?? (lastGood?.resetKey === resetKey ? lastGood.preview : null);
  const isHidden = debouncedMjml.trim().length === 0 || isSwitchingDrafts;
  const shown = isHidden ? null : current;
  const report = useMemo(() => (shown ? preflightReportOf(shown) : null), [shown]);

  return {
    html: shown?.html ?? null,
    subject: shown?.subject ?? null,
    previewText: shown?.previewText ?? null,
    report,
    isStale:
      shown !== null &&
      (shown !== settled || debouncedMjml !== draft.mjml || debouncedSubject !== draft.subject),
    isRendering: query.isFetching || isSwitchingDrafts,
    errorMessage: query.isError ? describeError(query.error).message : null,
    refresh: query.refetch,
  };
};
