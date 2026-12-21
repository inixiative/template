import { type FieldEntry, own } from '@inixiative/field-map';
import { type FieldMapEntry, NUMERIC_KINDS } from '@inixiative/json-rules';
import { dialect } from '@template/db/lens';
import {
  isArrayFieldOperator,
  isFieldReferenceOperator,
  type JsonFieldOperator,
} from '@template/shared/bracketQuery';
import { keyBy, mapValues } from 'lodash-es';

/**
 * @atlas
 * @kind constant
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */

export type FieldValueType = 'string' | 'number' | 'boolean' | 'enum';

export type OperatorOperand = {
  readonly valueKind: 'field' | 'boolean';
  readonly cardinality: 'one' | 'many';
  readonly acceptsNull: boolean;
  readonly acceptsNullElement: boolean;
  readonly acceptsFieldReference: boolean;
};

export type JsonOperatorOperand = {
  readonly valueKind: 'json' | 'string';
  readonly acceptsNull: boolean;
};

export type BareValueCapability = {
  readonly operator: string;
  readonly valueTypes: readonly (FieldValueType | 'null')[];
};

export type JsonFieldFilterCapability = {
  readonly kind: 'json';
  readonly operators: Readonly<Record<JsonFieldOperator, JsonOperatorOperand>>;
  readonly bare: BareValueCapability;
};

export type OperatorFieldFilterCapability = {
  readonly kind: 'scalar' | 'enum';
  readonly valueType: FieldValueType;
  readonly operators: Readonly<Record<string, OperatorOperand>>;
  readonly bare: BareValueCapability;
  readonly acceptsMode: boolean;
  readonly enumValues?: readonly string[];
};

export type FieldFilterCapability = JsonFieldFilterCapability | OperatorFieldFilterCapability;

export const JSON_FILTER_OPERATORS: Readonly<Record<JsonFieldOperator, JsonOperatorOperand>> = {
  equals: { valueKind: 'json', acceptsNull: true },
  not: { valueKind: 'json', acceptsNull: true },
  string_contains: { valueKind: 'string', acceptsNull: false },
  string_starts_with: { valueKind: 'string', acceptsNull: false },
  string_ends_with: { valueKind: 'string', acceptsNull: false },
};

const ENUM_OPERATOR_NAMES = ['equals', 'in', 'notIn', 'not'] as const;
const NUMERIC_OPERATOR_NAMES = ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'] as const;

const SCALAR_OPERATOR_NAMES_BY_TYPE: Record<string, readonly string[]> = {
  String: ['contains', 'startsWith', 'endsWith', 'equals', 'in', 'notIn', 'not'],
  Int: NUMERIC_OPERATOR_NAMES,
  BigInt: NUMERIC_OPERATOR_NAMES,
  Float: NUMERIC_OPERATOR_NAMES,
  Decimal: NUMERIC_OPERATOR_NAMES,
  DateTime: ['equals', 'gt', 'gte', 'lt', 'lte', 'not'],
  Boolean: ['equals', 'not'],
};

const NUMERIC_KIND_SET: ReadonlySet<string> = new Set(NUMERIC_KINDS);

const LIST_OPERATORS: Readonly<Record<string, OperatorOperand>> = {
  equals: {
    valueKind: 'field',
    cardinality: 'many',
    acceptsNull: true,
    acceptsNullElement: false,
    acceptsFieldReference: false,
  },
  has: {
    valueKind: 'field',
    cardinality: 'one',
    acceptsNull: true,
    acceptsNullElement: false,
    acceptsFieldReference: false,
  },
  hasEvery: {
    valueKind: 'field',
    cardinality: 'many',
    acceptsNull: false,
    acceptsNullElement: false,
    acceptsFieldReference: false,
  },
  hasSome: {
    valueKind: 'field',
    cardinality: 'many',
    acceptsNull: false,
    acceptsNullElement: false,
    acceptsFieldReference: false,
  },
  isEmpty: {
    valueKind: 'boolean',
    cardinality: 'one',
    acceptsNull: false,
    acceptsNullElement: false,
    acceptsFieldReference: false,
  },
};

const operatorOperandsFor = (
  operatorNames: readonly string[],
  acceptsNull: boolean,
): Readonly<Record<string, OperatorOperand>> =>
  mapValues(
    keyBy(operatorNames),
    (operatorName): OperatorOperand => ({
      valueKind: 'field',
      cardinality: isArrayFieldOperator(operatorName) ? 'many' : 'one',
      acceptsNull: acceptsNull && (operatorName === 'equals' || operatorName === 'not'),
      acceptsNullElement: acceptsNull && operatorName === 'in',
      acceptsFieldReference: isFieldReferenceOperator(operatorName),
    }),
  );

const NULLABLE_SCALAR_OPERATORS_BY_TYPE: Record<
  string,
  Readonly<Record<string, OperatorOperand>>
> = mapValues(SCALAR_OPERATOR_NAMES_BY_TYPE, (operatorNames) =>
  operatorOperandsFor(operatorNames, true),
);

const REQUIRED_SCALAR_OPERATORS_BY_TYPE: Record<
  string,
  Readonly<Record<string, OperatorOperand>>
> = mapValues(SCALAR_OPERATOR_NAMES_BY_TYPE, (operatorNames) =>
  operatorOperandsFor(operatorNames, false),
);

const NULLABLE_ENUM_OPERATORS = operatorOperandsFor(ENUM_OPERATOR_NAMES, true);
const REQUIRED_ENUM_OPERATORS = operatorOperandsFor(ENUM_OPERATOR_NAMES, false);

const scalarValueType = (type: string): Exclude<FieldValueType, 'enum'> => {
  if (type === 'Boolean') return 'boolean';
  if (NUMERIC_KIND_SET.has(type)) return 'number';
  return 'string';
};

const bareValueTypes = (
  valueType: FieldValueType,
  acceptsNull: boolean,
): readonly (FieldValueType | 'null')[] => (acceptsNull ? [valueType, 'null'] : [valueType]);

// Single source of truth for per-field filter capabilities, consumed by runtime
// (`buildWhereClause`, `jsonFilter`) and OpenAPI/Zod (`filterComponents`) so schema and
// execution never drift.
export const fieldFilterCapability = (
  field: FieldEntry | FieldMapEntry,
): FieldFilterCapability | undefined => {
  if (field.kind !== 'scalar' && field.kind !== 'enum') return undefined;

  if (field.kind === 'scalar' && field.type === 'Json') {
    if (field.isList) return undefined;
    return {
      kind: 'json',
      operators: JSON_FILTER_OPERATORS,
      bare: { operator: 'equals', valueTypes: ['boolean', 'null'] },
    };
  }

  if (field.isList) {
    if (!dialect.supportsScalarListSearch) return undefined;
    if (field.kind === 'scalar' && !own(SCALAR_OPERATOR_NAMES_BY_TYPE, field.type)) {
      return undefined;
    }
    const valueType: FieldValueType = field.kind === 'enum' ? 'enum' : scalarValueType(field.type);
    return {
      kind: field.kind,
      valueType,
      operators: LIST_OPERATORS,
      bare: { operator: 'has', valueTypes: [valueType, 'null'] },
      acceptsMode: false,
      ...(field.kind === 'enum' && 'values' in field ? { enumValues: field.values } : {}),
    };
  }

  const acceptsNull = !field.isRequired;

  if (field.kind === 'enum') {
    return {
      kind: 'enum',
      valueType: 'enum',
      operators: acceptsNull ? NULLABLE_ENUM_OPERATORS : REQUIRED_ENUM_OPERATORS,
      bare: { operator: 'equals', valueTypes: bareValueTypes('enum', acceptsNull) },
      acceptsMode: false,
      enumValues: 'values' in field ? field.values : undefined,
    };
  }

  const operators = own(
    acceptsNull ? NULLABLE_SCALAR_OPERATORS_BY_TYPE : REQUIRED_SCALAR_OPERATORS_BY_TYPE,
    field.type,
  );
  if (!operators) return undefined;
  const valueType = scalarValueType(field.type);
  return {
    kind: 'scalar',
    valueType,
    operators,
    bare: {
      operator: field.type === 'String' ? 'contains' : 'equals',
      valueTypes: bareValueTypes(valueType, acceptsNull),
    },
    acceptsMode: field.type === 'String' && Boolean(dialect.stringMode),
  };
};
