/**
 * @atlas
 * @kind type
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { Prisma } from '@template/db/generated/client/client';
import type { AccessorName, ModelName } from '@template/db/utils/modelNames';
import type {
  AttributeColumnName,
  AttributeFieldDefinition,
  AttributeListItem,
  AttributeValueType,
} from '@template/shared/attributes';
import type { SortDirection } from '@template/shared/orderBy';

export type AttributeModelConfig<A extends AccessorName = AccessorName> = {
  readonly model: A;
  /** Field identifying the attribute definition (e.g. `key` for Setting, `integrationMapId` for custom fields). */
  readonly locatorField?: string;
  /** Optional per-row discriminator column if a schemaless model stores valueType directly on the row. */
  readonly valueTypeField?: string;
  /** Optional polymorphic attachment model discriminator (e.g. `resourceModel` for Setting). */
  readonly resourceModelField?: string;
  /** Optional boolean column disabling an override row without deleting its payload. */
  readonly disabledField?: string;
  /** Optional code-first definition lookup keyed by `locatorField` value. */
  readonly resolveDefinition?: (locator: string) => AttributeFieldDefinition | undefined;
  readonly fetchDefinitionForRow?: (
    row: Record<string, unknown>,
  ) => Promise<AttributeFieldDefinition | undefined>;
};

export type AttributeRange<T extends number | Date | string = number | Date | string> = {
  gt?: T;
  gte?: T;
  lt?: T;
  lte?: T;
};

export type AttributeSortDirection = SortDirection;

export type AttributeOperatorOptions = {
  valueType?: AttributeValueType;
  definition?: AttributeFieldDefinition;
};

export type PrismaAttributeColumnPayload = {
  valueBoolean: boolean | null;
  valueText: string | null;
  valueNumber: number | null;
  valueDate: Date | null;
  valueJson: Prisma.InputJsonValue | typeof Prisma.DbNull;
  valueJsonArray: AttributeListItem[] | typeof Prisma.DbNull;
};

export type ValidatedAttributeWrite = {
  value: unknown;
  definition?: AttributeFieldDefinition;
  /** The column to store `value` in, for a type that is stored normalized. */
  normalizedColumn?: AttributeColumnName;
};

export type AttributeModelInput = AccessorName | ModelName;
