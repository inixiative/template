/**
 * @atlas
 * @kind constructor
 * @constructs lens
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Lens, LensNarrowing } from '@inixiative/json-rules';
import { omitForeignKeys } from '@template/db/lens/omitForeignKeys';
import { omitSensitiveFieldsFromLens } from '@template/db/lens/omitSensitiveFieldsFromLens';

export const omitSensitiveFieldsAndForeignKeys = (lens: Lens | LensNarrowing): LensNarrowing =>
  omitSensitiveFieldsFromLens(omitForeignKeys(lens));
