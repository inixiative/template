import { type FieldEntry, own } from '@inixiative/field-map';
import { type FieldMapEntry, NUMERIC_KINDS } from '@inixiative/json-rules';
import { dialect } from '@template/db/lens';
import {
  isArrayFieldOperator,
  isFieldReferenceOperator,
  type JsonFieldOperator,
  TRIGRAM_FIELD_OPERATORS,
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
  readonly valueKind: 'field' | 'boolean' | 'trigramTerm';
  readonly cardinality: 'one' | 'many';
  readonly acceptsNull: boolean;
  readonly acceptsNullElement: boolean;
  readonly acceptsFieldReference: boolean;
};

export type JsonOperatorValueKind = 'json' | 'string';

export type BareValueCapability = {
  readonly operator: string;
  readonly valueTypes: readonly (FieldValueType | 'null')[];
};

export type JsonFieldFilterCapability = {
  readonly kind: 'json';
  readonly operators: Readonly<Record<JsonFieldOperator, JsonOperatorValueKind>>;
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

export const JSON_FILTER_OPERATORS: Readonly<Record<JsonFieldOperator, JsonOperatorValueKind>> = {
  equals: 'json',
  not: 'json',
  string_contains: 'string',
  string_starts_with: 'string',
  string_ends_with: 'string',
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

const listOperand = (overrides: Partial<OperatorOperand> = {}): OperatorOperand => ({
  valueKind: 'field',
  cardinality: 'one',
  acceptsNull: false,
  acceptsNullElement: false,
  acceptsFieldReference: false,
  ...overrides,
});

const LIST_OPERATORS: Readonly<Record<string, OperatorOperand>> = {
  equals: listOperand({ cardinality: 'many', acceptsNull: true }),
  has: listOperand({ acceptsNull: true }),
  hasEvery: listOperand({ cardinality: 'many' }),
  hasSome: listOperand({ cardinality: 'many' }),
  isEmpty: listOperand({ valueKind: 'boolean' }),
};

const TRIGRAM_OPERANDS: Readonly<Record<string, OperatorOperand>> = mapValues(
  keyBy(TRIGRAM_FIELD_OPERATORS),
  (): OperatorOperand => ({
    valueKind: 'trigramTerm',
    cardinality: 'one',
    acceptsNull: false,
    acceptsNullElement: false,
    acceptsFieldReference: false,
  }),
);

type FieldFilterCapabilityOptions = {
  readonly trigramIndexed?: boolean;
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

const scalarValueType = (type: string): Exclude<FieldValueType, 'enum'> => {
  if (type === 'Boolean') return 'boolean';
  if (NUMERIC_KIND_SET.has(type)) return 'number';
  return 'string';
};

const bareValueTypes = (
  valueType: FieldValueType,
  acceptsNull: boolean,
): readonly (FieldValueType | 'null')[] => (acceptsNull ? [valueType, 'null'] : [valueType]);

export const fieldFilterCapability = (
  field: FieldEntry | FieldMapEntry,
  options: FieldFilterCapabilityOptions = {},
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
      operators: operatorOperandsFor(ENUM_OPERATOR_NAMES, acceptsNull),
      bare: { operator: 'equals', valueTypes: bareValueTypes('enum', acceptsNull) },
      acceptsMode: false,
      enumValues: 'values' in field ? field.values : undefined,
    };
  }

  const operatorNames = own(SCALAR_OPERATOR_NAMES_BY_TYPE, field.type);
  if (!operatorNames) return undefined;
  const valueType = scalarValueType(field.type);
  const operators = operatorOperandsFor(operatorNames, acceptsNull);
  return {
    kind: 'scalar',
    valueType,
    operators:
      field.type === 'String' && options.trigramIndexed
        ? { ...operators, ...TRIGRAM_OPERANDS }
        : operators,
    bare: {
      operator: field.type === 'String' ? 'contains' : 'equals',
      valueTypes: bareValueTypes(valueType, acceptsNull),
    },
    acceptsMode: field.type === 'String' && Boolean(dialect.stringMode),
  };
};
