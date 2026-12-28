/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type Condition, Operator } from '@inixiative/json-rules';
import {
  type PolymorphicAxis,
  partyFkColumns,
  polymorphicAxis,
} from '@template/db/registries/falsePolymorphism';
import type { ModelName } from '@template/db/utils/modelNames';
import { polymorphicArmColumns } from '@template/db/utils/polymorphicArmColumns';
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

/** Every FK column a false-polymorphic axis uses for a value; empty when the value carries no FK (platform, admin). */
export const polymorphicFkColumns = (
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
  const columns = polymorphicFkColumns(model, 'ownerModel', row.ownerModel);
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

/** Whether `columns` are exactly the FK columns an axis uses for a value, in any order. */
export const isArmColumns = (
  model: ModelName,
  axisField: string,
  value: string,
  columns: readonly string[],
): boolean => {
  const armColumns = polymorphicFkColumns(model, axisField, value);
  return (
    armColumns.length === columns.length && armColumns.every((column) => columns.includes(column))
  );
};

/** The column holding the id of the row an arm points at: null when the arm carries no FK, undefined for a member arm, which has none. */
export const armIdColumn = (
  model: ModelName,
  axisField: string,
  value: string,
): string | null | undefined => {
  const columns = polymorphicFkColumns(model, axisField, value);
  if (columns.length <= 1) return columns[0] ?? null;
  return polymorphicArmColumns(model, axisField, value).id;
};

/**
 * The column holding the id of the `value` row an axis points at, or null when the value carries no
 * FK (platform, admin). A composite arm answers through its relation (`Inquiry.targetSpace` on
 * `targetOrganizationId` + `targetSpaceId` → `targetSpaceId`); a member arm has no single id column.
 */
export const polymorphicFkColumn = (
  model: ModelName,
  axisField: string,
  value: string,
): string | null => {
  const idColumn = armIdColumn(model, axisField, value);
  if (idColumn !== undefined) return idColumn;
  throw new Error(
    `${model}.${axisField} value ${value} keys on ${polymorphicFkColumns(model, axisField, value).join('+')} and no single id; ask for polymorphicFkColumns, or give the axis a dualPolymorphismId`,
  );
};

export const requiredPolymorphicFkColumn = (
  model: ModelName,
  axisField: string,
  value: string,
): string => {
  const column = polymorphicFkColumn(model, axisField, value);
  if (!column)
    throw new Error(
      `${model}.${axisField} has no ${value} arm — add its FK column to the schema and to PolymorphismRegistry`,
    );
  return column;
};

/** The column naming the row an axis points at: its dual polymorphism id when it has one, else the arm's id column. */
export const axisTargetIdColumn = (
  model: ModelName,
  axis: PolymorphicAxis,
  value: string,
): string | null => axis.dualPolymorphismId ?? polymorphicFkColumn(model, axis.field, value);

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
  const fkColumn = dualId == null ? polymorphicFkColumn(model, axisField, kind) : null;
  const id = dualId ?? (fkColumn ? row[fkColumn] : null);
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
  const columnKinds = polymorphicFkColumns(model, axisField, value).map((column) => ({
    column,
    kind: kindWhoseRowTheColumnNames(model, axisField, column),
  }));
  return columnKinds.flatMap(({ column, kind }) => {
    if (!kind) return [];
    const isOwnerChain = columnKinds.some(
      (other) =>
        other.column !== column &&
        other.kind !== undefined &&
        polymorphicFkColumns(model, axisField, other.kind).includes(column),
    );
    return isOwnerChain ? [] : [{ kind, column }];
  });
};

/**
 * "This row's false-polymorphic axis points at the bound row": one arm per FK column, each pairing
 * the discriminator with an optional bind named for the kind, over the values whose arm identifies that
 * kind (`ownerKindsTheArmIdentifies`), so an organization does not read what is on its spaces. The axis
 * may be an owner, a provider, a resource, a sender — the shape is the same. An unbound kind compiles to
 * `column equals null`, which no row of that kind has (the polymorphism rule makes the column required), so
 * the arm matches nothing.
 */
export const conditionPolymorphicAxisPointsAtBoundRow = (
  model: ModelName,
  axisField: string,
): Condition => {
  const entries = axisEntries(model, axisField);
  for (const [value, armColumns] of entries) {
    if (armColumns.some((column) => !kindWhoseRowTheColumnNames(model, axisField, column))) {
      throw new Error(
        `${model}.${axisField} value ${value} keys on ${armColumns.join('+')}, which no single kind binds`,
      );
    }
  }
  return {
    any: partyFkColumns(polymorphicAxis(model, axisField)).flatMap((column) => {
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
