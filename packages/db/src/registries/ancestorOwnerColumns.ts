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
import { polymorphicArmColumns } from '@template/db/utils/polymorphicArmColumns';

export const ownerAxisField = 'ownerModel';

export type AncestorOwnerColumnMapping = {
  fromColumn: string;
  toColumn: string;
};

const hasOwnerAxis = (value: unknown): value is ModelName =>
  typeof value === 'string' &&
  isModelName(value) &&
  Boolean(polymorphismConfigForModel(value)?.axes.some((axis) => axis.field === ownerAxisField));

const axisFilesUnderOwner = (axis: PolymorphicAxis): boolean =>
  axis.field === ownerAxisField || axis.injectAncestorOwnerColumns === true;

/** Whether `axis` injects ancestor owner columns when its discriminator equals `value`. */
export const axisInjectsAncestorOwnerColumns = (
  axis: PolymorphicAxis,
  value: unknown,
): value is ModelName =>
  axisFilesUnderOwner(axis) &&
  typeof value === 'string' &&
  Object.hasOwn(axis.fkMap, value) &&
  hasOwnerAxis(value);

/** The arms on `axis` whose referenced records inject ancestor owner columns onto this axis. */
export const ancestorOwnerColumnArms = (axis: PolymorphicAxis): ModelName[] =>
  axisFilesUnderOwner(axis)
    ? Object.keys(axis.fkMap).filter((value): value is ModelName => hasOwnerAxis(value))
    : [];

/**
 * Column mappings from the referenced record's owner axis (`fromColumn`) onto this axis (`toColumn`).
 * Paired through the Prisma relations: for each owner kind the referenced record can have, the column
 * naming the same field of that kind's row.
 */
export const ancestorOwnerColumnMappings = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): AncestorOwnerColumnMapping[] => {
  if (!axisInjectsAncestorOwnerColumns(axis, value)) return [];
  const toColumnByFromColumn = new Map<string, string>();
  for (const [kind, keys] of Object.entries(polymorphicAxis(value, ownerAxisField).fkMap)) {
    if (!keys?.length) continue;
    if (!axis.fkMap[kind as PolymorphicValue]?.length)
      throw new Error(
        `${model}.${axis.field}=${value} is missing arm '${kind}' required to inject ${value}'s ancestor owner columns`,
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

export const ancestorOwnerColumns = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): string[] => ancestorOwnerColumnMappings(model, axis, value).map(({ toColumn }) => toColumn);

/** Every FK column a row holds when its axis says `value`: its arm's own plus injected ancestor owner columns. */
export const fkColumnsHeldOnAxis = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: unknown,
): string[] => [
  ...(axis.fkMap[value as PolymorphicValue] ?? []),
  ...ancestorOwnerColumns(model, axis, value),
];
