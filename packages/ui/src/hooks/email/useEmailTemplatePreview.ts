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
type Result = {
  draft: Draft;
  preview?: EmailTemplatePreview;
  defaults?: EmailTemplatePreview['sampleDefaults'];
  error?: string;
};

export const useEmailTemplatePreview = (
  render: Preview,
  { subject, mjml, slug, kind, locale, sampleData }: Draft,
  invalid = false,
) => {
  const draft = useMemo(
    () => ({ subject, mjml, slug, kind, locale, sampleData }),
    [subject, mjml, slug, kind, locale, sampleData],
  );
  const debounced = useDebounce(draft);
  const [result, setResult] = useState<Result>();
  const empty = !mjml.trim();
  const defaultsOnly = invalid && !result?.defaults;
  useEffect(() => {
    if (draft !== debounced || empty || (invalid && !defaultsOnly)) return;
    const controller = new AbortController();
    const { signal } = controller;
    void render(defaultsOnly ? { ...draft, sampleData: undefined } : draft, signal).then(
      ({ data }) => {
        if (!signal.aborted)
          setResult({
            draft,
            preview: defaultsOnly ? undefined : data,
            defaults: data.sampleDefaults,
          });
      },
      (error: unknown) => {
        if (!signal.aborted)
          setResult((previous) => ({
            draft,
            error: describeError(error).message,
            defaults: previous?.defaults,
          }));
      },
    );
    return () => controller.abort();
  }, [draft, debounced, empty, invalid, render, defaultsOnly]);
  const pending = !invalid && !empty && draft !== result?.draft;
  return {
    pending,
    empty,
    defaults: result?.defaults,
    preview: empty || invalid ? undefined : result?.preview,
    error: !invalid && !pending && !empty ? result?.error : undefined,
  };
};
