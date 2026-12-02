/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { useMutation } from '@tanstack/react-query';
import { RENDER_WARNING_CODE } from '@template/email/preflight/renderWarningCode';
import { describeError } from '@template/ui/lib/describeError';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';
import type { EmailTemplateDraft } from '@template/ui/lib/email/emailTemplateDraft';
import { groupPreflightFindings } from '@template/ui/lib/email/groupPreflightFindings';
import type { PreflightReport } from '@template/ui/lib/email/preflightReportTypes';
import { useCallback, useState } from 'react';

const DRAFT_FIELDS = ['mjml', 'subject', 'slug', 'locale', 'kind'] as const;

type PreflightDraft = EmailTemplateDraft & { resetKey: string };

type SavedEmailTemplate = EmailTemplateDraft & { id?: string };

type PreflightOutcome = {
  draft: PreflightDraft;
  report: PreflightReport | null;
  errorMessage: string | null;
};

type UseEmailTemplatePreflightArgs = {
  context: EmailAuthoringContext;
  draft: EmailTemplateDraft;
  enabled: boolean;
  resetKey: string;
};

const isSameDraft = (checked: EmailTemplateDraft, current: EmailTemplateDraft): boolean =>
  DRAFT_FIELDS.every((field) => (checked[field] ?? '') === (current[field] ?? ''));

const fetchPreflightReport = async (
  context: EmailAuthoringContext,
  draft: PreflightDraft,
): Promise<PreflightReport> => {
  const { data } = await emailAuthoringQueries(context).preflight({
    body: {
      mjml: draft.mjml,
      subject: draft.subject || undefined,
      slug: draft.slug || undefined,
      locale: draft.locale,
      kind: draft.kind,
    },
  });
  return {
    groups: groupPreflightFindings(data.findings),
    summary: data.summary,
    renderWarningCount: data.findings.filter((finding) => finding.code === RENDER_WARNING_CODE)
      .length,
  };
};

export const useEmailTemplatePreflight = ({
  context,
  draft,
  enabled,
  resetKey,
}: UseEmailTemplatePreflightArgs) => {
  const [checked, setChecked] = useState<PreflightOutcome | null>(null);

  const mutation = useMutation({
    mutationFn: (preflightDraft: PreflightDraft) => fetchPreflightReport(context, preflightDraft),
    retry: false,
  });

  const { mutate } = mutation;
  const check = useCallback(
    (preflightDraft: PreflightDraft) => {
      if (!enabled) return;
      mutate(preflightDraft, {
        onSuccess: (report) => setChecked({ draft: preflightDraft, report, errorMessage: null }),
        onError: (error) =>
          setChecked({
            draft: preflightDraft,
            report: null,
            errorMessage: describeError(error).message,
          }),
      });
    },
    [enabled, mutate],
  );

  const { mjml, subject, slug, locale, kind } = draft;
  const run = useCallback(
    () => check({ mjml, subject, slug, locale, kind, resetKey }),
    [check, mjml, subject, slug, locale, kind, resetKey],
  );

  const runForSaved = useCallback(
    ({ id, ...saved }: SavedEmailTemplate) => check({ ...saved, resetKey: id ?? resetKey }),
    [check, resetKey],
  );

  const settled = checked?.draft.resetKey === resetKey ? checked : null;

  return {
    report: settled?.report ?? null,
    isChecking: mutation.isPending && mutation.variables?.resetKey === resetKey,
    isStale: settled !== null && !isSameDraft(settled.draft, draft),
    errorMessage: settled?.errorMessage ?? null,
    run,
    runForSaved,
  };
};
