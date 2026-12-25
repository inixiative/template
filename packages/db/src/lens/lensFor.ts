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
import { settingListItemTypes } from '@template/shared/settings/settingListItemTypes';
import { SETTING_TREES } from '@template/shared/settings/trees';

// What each list setting holds, so a rule that looks for an item of another type is refused.
const jsonTypes = {
  Setting: { valueJsonArray: settingListItemTypes(Object.values(SETTING_TREES)) },
};

// createLens copies the whole field map, so every model's lens shares one copy.
const { maps } = createLens({
  maps: { prisma: { ...prismaMap, jsonTypes } },
  mapName: 'prisma',
  model: 'User',
});

export const lensFor = (model: ModelName): Lens => ({ maps, mapName: 'prisma', model });
