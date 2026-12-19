/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { db } from '@template/db/client';
import {
  carriedOwnerKeyPairs,
  keysHeldOnAxis,
  modelWhoseOwnerKeysAreCarried,
} from '@template/db/registries/carriedOwnerKeys';
import {
  type PolymorphicValue,
  polymorphicAxis,
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import { polymorphicKeyColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';

type Row = Record<string, unknown>;

type OwnerLookup = (
  model: ModelName,
  id: string,
  column: string,
) => Row | null | Promise<Row | null>;

// A tombstone still owns the keys of a persisted row.
const storedOwner: OwnerLookup = (model, id) =>
  id
    ? (db.withDeleted(() =>
        db.delegate(model).findUnique({ where: { id } }),
      ) as Promise<Row | null>)
    : null;

export const carryOwnerKeys = async (
  model: ModelName,
  row: Row,
  lookup: OwnerLookup = storedOwner,
): Promise<void> => {
  for (const axis of polymorphismConfigForModel(model)?.axes ?? []) {
    const value = row[axis.field] as PolymorphicValue;
    const carriedFrom = modelWhoseOwnerKeysAreCarried(axis, value);
    if (!carriedFrom) continue;
    const idColumn = polymorphicKeyColumn(model, axis.field, value);
    const carriedFromId = idColumn ? row[idColumn] : null;
    const carriedFromRow =
      idColumn && typeof carriedFromId === 'string'
        ? await lookup(carriedFrom, carriedFromId, idColumn)
        : null;
    const held = carriedFromRow
      ? keysHeldOnAxis(
          carriedFrom,
          polymorphicAxis(carriedFrom, 'ownerModel'),
          carriedFromRow.ownerModel,
        )
      : [];
    for (const { column, carriedKey } of carriedOwnerKeyPairs(model, axis, value))
      row[column] = carriedFromRow && held.includes(carriedKey) ? carriedFromRow[carriedKey] : null;
  }
};
