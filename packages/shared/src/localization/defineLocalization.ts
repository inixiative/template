/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { localizationSchema } from '@template/shared/localization/schemas';
import type { Localization, Messages } from '@template/shared/localization/types';
export const defineLocalization = <const T extends Messages>(
  block: Localization<T>,
): Localization<T> => {
  localizationSchema.parse(block);
  return block;
};
