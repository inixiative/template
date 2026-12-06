/**
 * @atlas
 * @kind utils
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { Prisma } from '@template/db';
import { relationsOfModel } from '@template/db/utils/prismaMapRelations';
import { uniqBy } from 'lodash-es';

export type SpaceKeyColumns = { spaceField: string; organizationField: string };

export const spaceKeyColumns = (model: Prisma.ModelName): SpaceKeyColumns[] =>
  uniqBy(
    relationsOfModel(model).flatMap(({ targetModel, foreignKey }) => {
      if (typeof foreignKey !== 'object' || !foreignKey?.organizationId) return [];
      if (targetModel === 'Space' && foreignKey.id)
        return [{ spaceField: foreignKey.id, organizationField: foreignKey.organizationId }];
      if (targetModel === 'SpaceUser' && foreignKey.spaceId)
        return [{ spaceField: foreignKey.spaceId, organizationField: foreignKey.organizationId }];
      return [];
    }),
    ({ spaceField }) => spaceField,
  );
