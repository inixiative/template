/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type Condition, Operator } from '@inixiative/json-rules';
import {
  type PolymorphicAxis,
  partyKeyColumns,
  polymorphicAxis,
} from '@template/db/registries/falsePolymorphism';
import type { ModelName } from '@template/db/utils/modelNames';
import { polymorphicArmColumns } from '@template/db/utils/polymorphicArmKeys';
import type { ModelRow } from '@template/shared/utils/modelRow';

export const BIND_NAME_BY_OWNER_MODEL = {
  User: 'userId',
  Organization: 'organizationId',
  Space: 'spaceId',
} as const;

export type BindableOwnerModel = keyof typeof BIND_NAME_BY_OWNER_MODEL;

export const BINDABLE_OWNER_MODELS = Object.keys(
  BIND_NAME_BY_OWNER_MODEL,
) as readonly BindableOwnerModel[];

/** Every key column a false-polymorphic axis uses for a value; empty when the value carries no key (platform, admin). */
export const polymorphicKeyColumns = (
  model: ModelName,
  axisField: string,
  value: string,
): string[] => [
  ...((polymorphicAxis(model, axisField).fkMap as Record<string, readonly string[] | undefined>)[
    value
  ] ?? []),
];

/**
 * Stable `(ownerModel, ownerId)` identity for any false-polymorphic owner row or ref (including
 * composite arms like `OrganizationUser` / `SpaceUser` and keyless arms like `default` / `admin`).
 * Throws if a keyed arm is missing any required key column so callers never silently collapse to a
 * shared fallback key.
 */
export const polymorphicOwnerIdentity = (
  model: ModelName,
  row: { ownerModel: string } & Record<string, unknown>,
): { ownerModel: string; ownerId: string } => {
  const columns = polymorphicKeyColumns(model, 'ownerModel', row.ownerModel);
  if (columns.length === 0) {
    return { ownerModel: row.ownerModel, ownerId: row.ownerModel };
  }
  const values = columns.map((column) => {
    const value = row[column];
    if (typeof value !== 'string' || value.length === 0) {
      throw new Error(
        `${model}.ownerModel=${row.ownerModel} requires non-empty ${column} for polymorphicOwnerIdentity`,
      );
    }
    return value;
  });
  return { ownerModel: row.ownerModel, ownerId: values.join(':') };
};

/** Whether `columns` are exactly the key columns an axis uses for a value, in any order. */
export const isArmColumns = (
  model: ModelName,
  axisField: string,
  value: string,
  columns: readonly string[],
): boolean => {
  const keys = polymorphicKeyColumns(model, axisField, value);
  return keys.length === columns.length && keys.every((key) => columns.includes(key));
};

/** The column holding the id of the row an arm points at: null when the arm carries no key, undefined for a member arm, which has none. */
export const armIdColumn = (
  model: ModelName,
  axisField: string,
  value: string,
): string | null | undefined => {
  const columns = polymorphicKeyColumns(model, axisField, value);
  if (columns.length <= 1) return columns[0] ?? null;
  return polymorphicArmColumns(model, axisField, value).id;
};

/**
 * The column holding the id of the `value` row an axis points at, or null when the value carries no
 * key (platform, admin). A composite arm answers through its relation (`Inquiry.targetSpace` on
 * `targetOrganizationId` + `targetSpaceId` → `targetSpaceId`); a member arm has no single id column.
 */
export const polymorphicKeyColumn = (
  model: ModelName,
  axisField: string,
  value: string,
): string | null => {
  const idColumn = armIdColumn(model, axisField, value);
  if (idColumn !== undefined) return idColumn;
  throw new Error(
    `${model}.${axisField} value ${value} keys on ${polymorphicKeyColumns(model, axisField, value).join('+')} and no single id; ask for polymorphicKeyColumns, or give the axis a dualPolymorphismId`,
  );
};

export const requiredPolymorphicKeyColumn = (
  model: ModelName,
  axisField: string,
  value: string,
): string => {
  const column = polymorphicKeyColumn(model, axisField, value);
  if (!column)
    throw new Error(
      `${model}.${axisField} has no ${value} arm — add its key column to the schema and to PolymorphismRegistry`,
    );
  return column;
};

/** The column naming the row an axis points at: its dual polymorphism id when it has one, else the arm's id column. */
export const axisTargetIdColumn = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: string,
): string | null => axis.dualPolymorphismId ?? polymorphicKeyColumn(model, axis.field, value);

/**
 * The row a false-polymorphic axis points at, its kind and id, or null when it points at nobody.
 * A dual axis names it by its dual polymorphism id, and by the typed FK until that id is written.
 */
export const rowPolymorphicAxisPointsAt = (
  row: Record<string, unknown>,
  model: ModelName,
  axisField: string,
): ModelRow | null => {
  const kind = row[axisField];
  if (typeof kind !== 'string') return null;
  const { dualPolymorphismId } = polymorphicAxis(model, axisField);
  const dualId = dualPolymorphismId ? row[dualPolymorphismId] : null;
  const keyColumn = dualId == null ? polymorphicKeyColumn(model, axisField, kind) : null;
  const id = dualId ?? (keyColumn ? row[keyColumn] : null);
  return typeof id === 'string' ? { model: kind, id } : null;
};

export const polymorphicBindings = (
  ownerModel: BindableOwnerModel,
  ownerId: string,
): Record<string, string> => ({
  [BIND_NAME_BY_OWNER_MODEL[ownerModel]]: ownerId,
});

export const isBindableOwnerModel = (value: string): value is BindableOwnerModel =>
  value in BIND_NAME_BY_OWNER_MODEL;

const axisEntries = (model: ModelName, axisField: string) =>
  Object.entries(polymorphicAxis(model, axisField).fkMap) as [string, readonly string[]][];

const kindWhoseRowTheColumnNames = (
  model: ModelName,
  axisField: string,
  column: string,
): BindableOwnerModel | undefined =>
  axisEntries(model, axisField).find(
    ([value]) => isBindableOwnerModel(value) && armIdColumn(model, axisField, value) === column,
  )?.[0] as BindableOwnerModel | undefined;

/**
 * The owner kinds a value's arm identifies, each with its column: every key column except one that is
 * the owner chain of a narrower kind the arm also carries. `Space` identifies Space (its organizationId
 * is its chain); `SpaceUser` identifies Space and User; `OrganizationUser` identifies Organization and User.
 */
export const ownerKindsTheArmIdentifies = (
  model: ModelName,
  axisField: string,
  value: string,
): { kind: BindableOwnerModel; column: string }[] => {
  const keyed = polymorphicKeyColumns(model, axisField, value).map((column) => ({
    column,
    kind: kindWhoseRowTheColumnNames(model, axisField, column),
  }));
  return keyed.flatMap(({ column, kind }) => {
    if (!kind) return [];
    const isOwnerChain = keyed.some(
      (other) =>
        other.column !== column &&
        other.kind !== undefined &&
        polymorphicKeyColumns(model, axisField, other.kind).includes(column),
    );
    return isOwnerChain ? [] : [{ kind, column }];
  });
};

/**
 * "This row's false-polymorphic axis points at the bound row": one arm per key column, each pairing
 * the discriminator with an optional bind named for the kind, over the values whose arm identifies that
 * kind (`ownerKindsTheArmIdentifies`), so an organization does not read what is on its spaces. The axis
 * may be an owner, a provider, a resource, a sender — the shape is the same. An unbound kind compiles to
 * `key equals null`, which no row of that kind has (the polymorphism rule makes the key required), so
 * the arm matches nothing.
 */
export const conditionPolymorphicAxisPointsAtBoundRow = (
  model: ModelName,
  axisField: string,
): Condition => {
  const entries = axisEntries(model, axisField);
  for (const [value, keys] of entries) {
    if (keys.some((column) => !kindWhoseRowTheColumnNames(model, axisField, column))) {
      throw new Error(
        `${model}.${axisField} value ${value} keys on ${keys.join('+')}, which no single kind binds`,
      );
    }
  }
  return {
    any: partyKeyColumns(polymorphicAxis(model, axisField)).flatMap((column) => {
      const kind = kindWhoseRowTheColumnNames(model, axisField, column);
      if (!kind) return [];
      const values = entries
        .filter(([value]) =>
          ownerKindsTheArmIdentifies(model, axisField, value).some(
            (identified) => identified.column === column,
          ),
        )
        .map(([value]) => value);
      return [
        {
          all: [
            { field: axisField, operator: Operator.in, value: values },
            {
              field: column,
              operator: Operator.equals,
              bind: BIND_NAME_BY_OWNER_MODEL[kind],
              bindOptional: true,
            },
          ],
        },
      ];
    }),
  };
};
