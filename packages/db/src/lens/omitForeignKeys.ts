/**
 * @atlas
 * @kind constructor
 * @constructs lens
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Lens, LensNarrowing, NarrowingDefaults } from '@inixiative/json-rules';
import { foreignKeyColumns } from '@template/db/lens/foreignKeyColumns';
import { ModelNames } from '@template/db/utils/modelNames';
import { mapValues, pickBy } from 'es-toolkit';

const foreignKeyDefaults: NarrowingDefaults = {
  models: pickBy(
    mapValues(ModelNames, (model) => ({ omits: foreignKeyColumns(model) })),
    ({ omits }) => omits.length > 0,
  ),
};

export const omitForeignKeys = (lens: Lens | LensNarrowing): LensNarrowing => ({
  parent: lens,
  mapDefaults: { prisma: foreignKeyDefaults },
});
