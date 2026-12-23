/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { db } from '@template/db/client';
import {
  ancestorOwnerKeyMappings,
  ancestorOwnerModel,
  keysHeldOnAxis,
  ownerAxisField,
} from '@template/db/registries/ancestorOwnerKeys';
import {
  type PolymorphicValue,
  polymorphicAxis,
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import { polymorphicKeyColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';

type Row = Record<string, unknown>;

export type AncestorOwnerLookup = (
  model: ModelName,
  id: string,
  column: string,
) => Row | null | Promise<Row | null>;

// A tombstone still owns the keys of a persisted row.
const storedOwner: AncestorOwnerLookup = (model, id) =>
  id
    ? (db.withDeleted(() =>
        db.delegate(model).findUnique({ where: { id } }),
      ) as Promise<Row | null>)
    : null;

export const injectAncestorOwnerKeys = async (
  model: ModelName,
  row: Row,
  lookup: AncestorOwnerLookup = storedOwner,
): Promise<void> => {
  for (const axis of polymorphismConfigForModel(model)?.axes ?? []) {
    const value = row[axis.field] as PolymorphicValue;
    const ancestorModel = ancestorOwnerModel(axis, value);
    if (!ancestorModel) continue;
    const idColumn = polymorphicKeyColumn(model, axis.field, value);
    const ancestorId = idColumn ? row[idColumn] : null;
    const ancestorRow =
      idColumn && typeof ancestorId === 'string'
        ? await lookup(ancestorModel, ancestorId, idColumn)
        : null;
    const held = ancestorRow
      ? keysHeldOnAxis(
          ancestorModel,
          polymorphicAxis(ancestorModel, ownerAxisField),
          ancestorRow.ownerModel,
        )
      : [];
    for (const { fromColumn, toColumn } of ancestorOwnerKeyMappings(model, axis, value))
      row[toColumn] = ancestorRow && held.includes(fromColumn) ? ancestorRow[fromColumn] : null;
  }
};
