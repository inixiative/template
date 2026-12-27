/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 */
import { type RelationInfo, relationsOf } from '@inixiative/field-map';
import { prismaMap } from '@template/db/generated/prismaMap';
import {
  type AccessorName,
  type ModelName,
  toAccessor,
  toModelName,
} from '@template/db/utils/modelNames';
import { isString } from 'es-toolkit';

// field-map shortens a single same-name pair to the column name.
const localColumnByReferencedColumn = ({ foreignKey, isList }: RelationInfo) => {
  if (isList || !foreignKey) return null;
  return isString(foreignKey) ? { [foreignKey]: foreignKey } : foreignKey;
};

/** A model's relation, with the target's typed model name and accessor. */
export type ModelRelation = {
  /** The relation field's name on the model. */
  field: string;
  targetModel: ModelName;
  targetAccessor: AccessorName;
  /** Referenced column to local column for a forward to-one, null otherwise. */
  foreignKey: Readonly<Record<string, string>> | null;
  isRequired: boolean;
};

/** A model's relations as field-map's `relationsOf` lists them, with the target's PascalCase
 *  model name and camelCase accessor. */
export const relationsOfModel = (modelName: ModelName): ModelRelation[] =>
  relationsOf(prismaMap, modelName).map((relation) => ({
    field: relation.field,
    targetModel: toModelName(relation.targetModel),
    targetAccessor: toAccessor(relation.targetModel),
    foreignKey: localColumnByReferencedColumn(relation),
    isRequired: relation.isRequired,
  }));
