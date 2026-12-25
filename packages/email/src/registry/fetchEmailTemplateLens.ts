/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration } from '@inixiative/rules-builder';
import { fetchStoredLensAndBuildEmailLens } from '@template/email/registry/emailLensFor';
import { fetchSourceValuesOfEmailLens } from '@template/email/registry/fetchSourceValuesOfEmailLens';
import type { OwnerScope } from '@template/email/render/types';
import {
  type EmailSurface,
  emailRuleDecoration,
  emailSurface,
  emailSurfaceSourceValues,
} from '@template/email/rules';

export type EmailTemplateLensSurface = {
  source: EmailSurface;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

export const fetchEmailTemplateLens = async (
  slug: string,
  owner: OwnerScope,
): Promise<EmailTemplateLensSurface> => {
  const lens = await fetchStoredLensAndBuildEmailLens(slug, owner);
  const source = emailSurface(lens);
  return {
    source,
    sourceValues: emailSurfaceSourceValues(await fetchSourceValuesOfEmailLens(lens)),
    decoration: emailRuleDecoration(source),
  };
};
