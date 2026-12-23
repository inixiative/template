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
  polymorphismConfigForModel,
} from '@template/db/registries/falsePolymorphism';
import { isModelName, type ModelName } from '@template/db/utils/modelNames';
import { polymorphicArmColumns } from '@template/db/utils/polymorphicArmKeys';

export const ownerAxisField = 'ownerModel';

export type AncestorOwnerKeyMapping = {
  fromColumn: string;
  toColumn: string;
};

const hasOwnerAxis = (value: unknown): value is ModelName =>
  typeof value === 'string' &&
  isModelName(value) &&
  Boolean(polymorphismConfigForModel(value)?.axes.some((axis) => axis.field === ownerAxisField));

const axisFilesUnderOwner = (axis: PolymorphicAxis): boolean =>
  axis.field === ownerAxisField || axis.injectAncestorOwnerKeys === true;

/** Whether `axis` injects ancestor owner keys when its discriminator equals `value`. */
export const axisInjectsAncestorOwnerKeys = (
  axis: PolymorphicAxis,
  value: unknown,
): value is ModelName =>
  axisFilesUnderOwner(axis) &&
  typeof value === 'string' &&
  Object.hasOwn(axis.fkMap, value) &&
  hasOwnerAxis(value);

/** The arms on `axis` whose referenced records inject ancestor owner keys onto this axis. */
export const ancestorOwnerKeyArms = (axis: PolymorphicAxis): ModelName[] =>
  axisFilesUnderOwner(axis)
    ? Object.keys(axis.fkMap).filter((value): value is ModelName => hasOwnerAxis(value))
    : [];

/**
 * Column mappings from the referenced record's owner axis (`fromColumn`) onto this axis (`toColumn`).
 * Paired through the Prisma relations: for each owner kind the referenced record can have, the column
 * naming the same field of that kind's row.
 */
export const ancestorOwnerKeyMappings = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): AncestorOwnerKeyMapping[] => {
  if (!axisInjectsAncestorOwnerKeys(axis, value)) return [];
  const toColumnByFromColumn = new Map<string, string>();
  for (const [kind, keys] of Object.entries(polymorphicAxis(value, ownerAxisField).fkMap)) {
    if (!keys?.length) continue;
    if (!axis.fkMap[kind as PolymorphicValue]?.length)
      throw new Error(
        `${model}.${axis.field}=${value} is missing arm '${kind}' required to inject ${value}'s ancestor owner keys`,
      );
    const own = polymorphicArmColumns(model, axis.field, kind);
    for (const [field, fromColumn] of Object.entries(
      polymorphicArmColumns(value, ownerAxisField, kind),
    )) {
      const toColumn = own[field];
      if (!toColumn)
        throw new Error(`${model}.${axis.field}=${kind} has no column for ${kind}.${field}`);
      const existing = toColumnByFromColumn.get(fromColumn);
      if (existing && existing !== toColumn)
        throw new Error(
          `${model}.${axis.field}=${value} maps ${value}.${fromColumn} ambiguously to ${existing} and ${toColumn}`,
        );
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
