/**
 * @atlas
 * @kind constructor
 * @constructs lens
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Lens, LensNarrowing, NarrowingDefaults } from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { foreignKeyColumns } from '@template/db/lens/foreignKeyColumns';
import { mapValues, pickBy } from 'es-toolkit';

const foreignKeyDefaults: NarrowingDefaults = {
  models: pickBy(
    mapValues(prismaMap.models, (_def, model) => ({ omits: foreignKeyColumns(model) })),
    ({ omits }) => omits.length > 0,
  ),
};

export const omitForeignKeys = (lens: Lens | LensNarrowing): LensNarrowing => ({
  parent: lens,
  mapDefaults: { prisma: foreignKeyDefaults },
});
