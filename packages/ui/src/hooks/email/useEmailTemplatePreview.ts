/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { EmailTemplatePreview } from '@template/sdk';
import { useDebounce } from '@template/ui/hooks/useDebounce';
import { describeError } from '@template/ui/lib/describeError';
import { emailAuthoringContextKey } from '@template/ui/lib/email/emailAuthoringContextKey';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import type { EmailTemplateDraft } from '@template/ui/lib/email/emailTemplateDraft';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useEffect, useState } from 'react';

const PREVIEW_DEBOUNCE_MS = 600;

type UseEmailTemplatePreviewArgs = {
  context: AuthenticatedContext;
  draft: EmailTemplateDraft;
  enabled: boolean;
  resetKey: string;
};

type LastGoodPreview = { resetKey: string; preview: EmailTemplatePreview };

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
      const { data } = await emailTemplateContextQueries(context).preview({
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
  const isStale = debouncedMjml.trim().length === 0 || isSwitchingDrafts;

  return {
    html: isStale ? null : (current?.html ?? null),
    subject: isStale ? null : (current?.subject ?? null),
    previewText: isStale ? null : (current?.previewText ?? null),
    fromName: isStale ? null : (current?.fromName ?? null),
    renderWarnings: isStale ? [] : (current?.renderWarnings ?? []),
    isRendering: query.isFetching || isSwitchingDrafts,
    errorMessage: query.isError ? describeError(query.error).message : null,
  };
};
