/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:sdk
 */

import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { useQuery } from '@tanstack/react-query';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailAuthoringContextKey } from '@template/ui/lib/email/emailAuthoringContextKey';
import { emailAuthoringQueries } from '@template/ui/lib/email/emailAuthoringQueries';

export type EmailRuleSurface = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

export const emailRuleSurfaceQueryKey = (
  context: EmailAuthoringContext,
  slug: string,
  locale?: string,
) => ['email-rule-surface', ...emailAuthoringContextKey(context), slug, locale ?? 'en'] as const;

export const useEmailRuleSurface = (
  context: EmailAuthoringContext,
  slug: string | undefined,
  locale?: string,
) =>
  useQuery({
    queryKey: emailRuleSurfaceQueryKey(context, slug ?? '', locale),
    queryFn: async (): Promise<EmailRuleSurface> => {
      const { data } = await emailAuthoringQueries(context).ruleSurface({
        body: { slug: slug ?? '', locale },
      });
      return {
        source: data.source as RuleBuilderSource,
        sourceValues: data.sourceValues as SourceValues[],
        decoration: data.decoration as Decoration,
      };
    },
    enabled: Boolean(slug),
    staleTime: Number.POSITIVE_INFINITY,
  });
