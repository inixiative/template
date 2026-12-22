/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import type { SourceValues } from '@inixiative/json-rules';
import { fetchStoredLensAndBuildEmailLens } from '@template/email/registry/emailLensFor';
import type { OwnerScope } from '@template/email/render';
import {
  type EmailRuleDecoration,
  type EmailSurface,
  emailRuleDecoration,
  emailSurface,
  emailSurfaceSourceValues,
} from '@template/email/rules';
import { fetchSourceValuesOfEmailLens } from '#/lib/email/fetchSourceValuesOfEmailLens';

export type EmailTemplateLensResponse = {
  source: EmailSurface;
  sourceValues: SourceValues[];
  decoration: EmailRuleDecoration;
};

export const fetchEmailTemplateLens = async (
  slug: string,
  owner: OwnerScope,
): Promise<EmailTemplateLensResponse> => {
  const lens = await fetchStoredLensAndBuildEmailLens(slug, owner);
  return {
    source: emailSurface(lens),
    sourceValues: emailSurfaceSourceValues(await fetchSourceValuesOfEmailLens(lens)),
    decoration: emailRuleDecoration(lens),
  };
};
