/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import {
  type SaveComponentInput,
  type SaveComponentOptions,
  type SaveComponentResult,
  saveEmailComponent as saveComponentWithoutLens,
} from '@template/email/render';
import { fetchStoredLensAndBuildEmailLens } from '#/lib/email/emailLensFor';

export const saveEmailComponent = async (
  input: SaveComponentInput,
  options: Pick<SaveComponentOptions, 'assertCanWriteComponents'> = {},
): Promise<SaveComponentResult> =>
  saveComponentWithoutLens(input, {
    ...options,
    lensFor: fetchStoredLensAndBuildEmailLens,
  });
