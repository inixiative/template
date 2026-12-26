/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { useQuery } from '@tanstack/react-query';
import { adminEmailTemplateReadLens } from '@template/sdk';
import { makeAuthenticatedApiFetch } from '@template/ui/lib/makeAuthenticatedApiFetch';
import { useAppStore } from '@template/ui/store';

export type EmailTemplateLens = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

export const emailLensQueryKey = (slug: string, locale?: string) =>
  ['email-lens', slug, locale ?? 'en'] as const;

export const useEmailLens = (slug: string | undefined, locale?: string) =>
  useQuery({
    queryKey: emailLensQueryKey(slug ?? '', locale),
    queryFn: async (): Promise<EmailTemplateLens> => {
      const { spoofUserEmail } = useAppStore.getState().auth;
      const { data } = await makeAuthenticatedApiFetch(
        (requestOptions) =>
          adminEmailTemplateReadLens({
            ...requestOptions,
            query: { slug: slug ?? '', locale },
            throwOnError: true,
          }),
        { spoofUserEmail },
      )();
      return {
        source: data.source as RuleBuilderSource,
        sourceValues: data.sourceValues as SourceValues[],
        decoration: data.decoration as Decoration,
      };
    },
    enabled: Boolean(slug),
    staleTime: Number.POSITIVE_INFINITY,
  });
