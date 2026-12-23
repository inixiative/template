/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import {
  type PolymorphicAxis,
  type PolymorphicValue,
  polymorphicAxis,
} from '@template/db/registries/falsePolymorphism';
import type { ModelName } from '@template/db/utils/modelNames';
import { polymorphicArmColumns } from '@template/db/utils/polymorphicArmKeys';

export const ownerAxisField = 'ownerModel';

export type AncestorOwnerKeyMapping = {
  fromColumn: string;
  toColumn: string;
};

/** The ancestor model whose owner keys are injected when an axis says `value`, or null when none apply. */
export const ancestorOwnerModel = (axis: PolymorphicAxis, value: unknown): ModelName | null =>
  axis.ancestorOwnerKeysRegistry?.includes(value as ModelName) ? (value as ModelName) : null;

/**
 * Column mappings from the ancestor record's owner axis (`fromColumn`) onto this axis (`toColumn`).
 * Paired through the Prisma relations: for each owner kind both axes point at, the column naming the
 * same field of that kind's row.
 */
export const ancestorOwnerKeyMappings = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): AncestorOwnerKeyMapping[] => {
  const ancestorModel = ancestorOwnerModel(axis, value);
  if (!ancestorModel) return [];
  const toColumnByFromColumn = new Map<string, string>();
  for (const [kind, keys] of Object.entries(polymorphicAxis(ancestorModel, ownerAxisField).fkMap)) {
    if (!keys?.length || !axis.fkMap[kind as PolymorphicValue]?.length) continue;
    const own = polymorphicArmColumns(model, axis.field, kind);
    for (const [field, fromColumn] of Object.entries(
      polymorphicArmColumns(ancestorModel, ownerAxisField, kind),
    )) {
      const toColumn = own[field];
      if (!toColumn)
        throw new Error(`${model}.${axis.field}=${kind} has no column for ${kind}.${field}`);
      toColumnByFromColumn.set(fromColumn, toColumn);
    }
  }
  return [...toColumnByFromColumn].map(([fromColumn, toColumn]) => ({ fromColumn, toColumn }));
};

export const ancestorOwnerKeyColumns = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): string[] => ancestorOwnerKeyMappings(model, axis, value).map(({ toColumn }) => toColumn);

/** Every key column a row holds when its axis says `value`: its arm's own plus injected ancestor owner keys. */
export const keysHeldOnAxis = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): string[] => [
  ...(axis.fkMap[value as PolymorphicValue] ?? []),
  ...ancestorOwnerKeyColumns(model, axis, value),
];
