/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  fetchLensThroughOwnerCascade,
  ownerScopeOf,
  type SaveComponentInput,
  type SaveComponentOptions,
  type SaveComponentResult,
  type SaveTemplateInput,
  type SaveTemplateOptions,
  type SaveTemplateResult,
  saveEmailComponent as saveComponentWithoutLens,
  saveEmailTemplate as saveWithoutLens,
  type ValidatedComponentSave,
  type ValidatedTemplateSave,
  validateEmailComponentSave as validateComponentWithoutLens,
  validateEmailTemplateSave as validateWithoutLens,
} from '@template/email/render';
import { emailLensFor, fetchStoredLensAndBuildEmailLens } from '#/lib/email/emailLensFor';

const templateOptionsWithLens = async (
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

export const validateEmailTemplateSave = async (
  input: SaveTemplateInput,
  options: Pick<SaveTemplateOptions, 'assertCanWriteComponents'> = {},
): Promise<ValidatedTemplateSave> =>
  validateWithoutLens(input, await templateOptionsWithLens(input, options));

export const saveEmailTemplate = async (
  input: SaveTemplateInput,
  options: Pick<SaveTemplateOptions, 'assertCanWriteComponents'> = {},
): Promise<SaveTemplateResult> =>
  saveWithoutLens(input, await templateOptionsWithLens(input, options));

export const validateEmailComponentSave = async (
  input: SaveComponentInput,
  options: Pick<SaveComponentOptions, 'assertCanWriteComponents'> = {},
): Promise<ValidatedComponentSave> =>
  validateComponentWithoutLens(input, {
    ...options,
    lensFor: fetchStoredLensAndBuildEmailLens,
  });

export const saveEmailComponent = async (
  input: SaveComponentInput,
  options: Pick<SaveComponentOptions, 'assertCanWriteComponents'> = {},
): Promise<SaveComponentResult> =>
  saveComponentWithoutLens(input, {
    ...options,
    lensFor: fetchStoredLensAndBuildEmailLens,
  });
