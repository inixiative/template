/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { db } from '@template/db/client';
import {
  ancestorOwnerColumnMappings,
  axisInjectsAncestorOwnerColumns,
  fkColumnsHeldOnAxis,
  ownerAxisField,
} from '@template/db/registries/ancestorOwnerColumns';
import {
  type PolymorphicValue,
  polymorphicAxis,
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import { polymorphicFkColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';

type Row = Record<string, unknown>;

export type AncestorOwnerLookup = (
  model: ModelName,
  id: string,
  column: string,
) => Row | null | Promise<Row | null>;

// A tombstone still owns the columns of a persisted row.
const storedOwner: AncestorOwnerLookup = (model, id) =>
  id
    ? (db.withDeleted(() =>
        db.delegate(model).findUnique({ where: { id } }),
      ) as Promise<Row | null>)
    : null;

export const injectAncestorOwnerColumns = async (
  model: ModelName,
  row: Row,
  lookup: AncestorOwnerLookup = storedOwner,
): Promise<void> => {
  for (const axis of polymorphismConfigForModel(model)?.axes ?? []) {
    const value = row[axis.field] as PolymorphicValue;
    if (!axisInjectsAncestorOwnerColumns(axis, value)) continue;
    const idColumn = polymorphicFkColumn(model, axis.field, value);
    const ancestorId = idColumn ? row[idColumn] : null;
    const ancestorRow =
      idColumn && typeof ancestorId === 'string' ? await lookup(value, ancestorId, idColumn) : null;
    const held = ancestorRow
      ? fkColumnsHeldOnAxis(value, polymorphicAxis(value, ownerAxisField), ancestorRow.ownerModel)
      : [];
    for (const { fromColumn, toColumn } of ancestorOwnerColumnMappings(model, axis, value))
      row[toColumn] = ancestorRow && held.includes(fromColumn) ? ancestorRow[fromColumn] : null;
  }
};
