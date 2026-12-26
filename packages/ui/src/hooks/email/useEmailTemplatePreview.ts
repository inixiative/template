/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { EmailTemplatePreview, MePreviewEmailTemplateData } from '@template/sdk';
import { useDebounce } from '@template/ui/hooks/useDebounce';
import { describeError } from '@template/ui/lib/describeError';
import type { emailTemplateQueries } from '@template/ui/lib/email/emailTemplateQueries';
import { useEffect, useMemo, useState } from 'react';

type Draft = MePreviewEmailTemplateData['body'];
type Preview = ReturnType<typeof emailTemplateQueries>['preview'];
type Result = { draft: Draft; preview?: EmailTemplatePreview; error?: string };

export const useEmailTemplatePreview = (
  render: Preview,
  { subject, mjml, slug, kind, locale }: Draft,
) => {
  const draft = useMemo(
    () => ({ subject, mjml, slug, kind, locale }),
    [subject, mjml, slug, kind, locale],
  );
  const debounced = useDebounce(draft);
  const [result, setResult] = useState<Result>();
  const empty = !mjml.trim();
  useEffect(() => {
    if (draft !== debounced || empty) return;
    const controller = new AbortController();
    const { signal } = controller;
    void render(draft, signal).then(
      ({ data }) => {
        if (!signal.aborted) setResult({ draft, preview: data });
      },
      (error: unknown) => {
        if (!signal.aborted) setResult({ draft, error: describeError(error).message });
      },
    );
    return () => controller.abort();
  }, [draft, debounced, empty, render]);
  const pending = !empty && draft !== result?.draft;
  return {
    pending,
    empty,
    preview: empty ? undefined : result?.preview,
    error: !pending && !empty ? result?.error : undefined,
  };
};
