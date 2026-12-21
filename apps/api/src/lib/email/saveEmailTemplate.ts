/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  fetchLensThroughOwnerCascade,
  ownerScopeOf,
  type SaveTemplateInput,
  type SaveTemplateOptions,
  type SaveTemplateResult,
  saveEmailTemplate as saveWithoutLens,
} from '@template/email/render';
import { emailLensFor, fetchStoredLensAndBuildEmailLens } from '#/lib/email/emailLensFor';

const fetchLensIntoSaveTemplateOptions = async (
  input: SaveTemplateInput,
  options: Pick<SaveTemplateOptions, 'assertCanWriteComponents'>,
): Promise<SaveTemplateOptions> => {
  const owner = ownerScopeOf(input);
  const lens = emailLensFor(
    input.slug,
    owner,
    input.lens ?? (await fetchLensThroughOwnerCascade(input.slug, owner)),
  );
  return {
    ...options,
    lens,
    lensFor: fetchStoredLensAndBuildEmailLens,
  };
};

export const saveEmailTemplate = async (
  input: SaveTemplateInput,
  options: Pick<SaveTemplateOptions, 'assertCanWriteComponents'> = {},
): Promise<SaveTemplateResult> =>
  saveWithoutLens(input, await fetchLensIntoSaveTemplateOptions(input, options));
