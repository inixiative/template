/**
 * @atlas
 * @kind constructor
 * @constructs lens
 * @partOf infrastructure:prisma
 * @uses none
 */
import { createLens, type Lens } from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import type { ModelName } from '@template/db/utils/modelNames';

// createLens copies the whole field map, so every model's lens shares one copy.
const { maps } = createLens({ maps: { prisma: prismaMap }, mapName: 'prisma', model: 'User' });

export const lensFor = (model: ModelName): Lens => ({ maps, mapName: 'prisma', model });
