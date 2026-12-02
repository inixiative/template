/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses none
 */
import { useEmailTemplatePreflight } from '@template/ui/hooks/email/useEmailTemplatePreflight';
import { useDebounce } from '@template/ui/hooks/useDebounce';
import { EMAIL_PREFLIGHT_DEBOUNCE_MS } from '@template/ui/lib/email/emailPreflightDebounceMs';
import { useEffect, useRef } from 'react';

export const useEmailTemplatePreflightWhileEditing = (
  args: Parameters<typeof useEmailTemplatePreflight>[0],
) => {
  const preflight = useEmailTemplatePreflight(args);
  const { mjml, subject, slug, locale, kind } = args.draft;
  const debouncedDraft = useDebounce(
    [subject, mjml, slug, locale, kind].map((value) => value ?? '').join('\u0000'),
    EMAIL_PREFLIGHT_DEBOUNCE_MS,
  );
  const runPreflight = useRef(preflight.run);
  runPreflight.current = preflight.run;
  useEffect(() => {
    if (debouncedDraft) runPreflight.current();
  }, [debouncedDraft]);
  return preflight;
};
