import type { FieldEntry } from '@inixiative/field-map';
import type { FieldMapEntry } from '@inixiative/json-rules';
import { dialect } from '@template/db/lens';
import {
  isArrayFieldOperator,
  isFieldReferenceOperator,
  isNullableFieldOperator,
} from '@template/shared/bracketQuery';
import { keyBy, mapValues } from 'lodash-es';

/**
 * @atlas
 * @kind constant
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */

export type FieldValueType = 'string' | 'number' | 'boolean' | 'enum' | 'json';

export type OperatorOperand = {
  readonly valueKind: 'field' | 'boolean';
  readonly cardinality: 'one' | 'many';
  readonly nullable: boolean;
  readonly nullableElement: boolean;
  readonly fieldReference: boolean;
};

export type BareValueCapability = {
  readonly operator: string;
  readonly valueTypes: readonly (Exclude<FieldValueType, 'json'> | 'null')[];
};

export type FieldFilterCapability = {
  readonly kind: 'scalar' | 'enum' | 'json';
  readonly scalarType?: string;
  readonly isList: boolean;
  readonly valueType: FieldValueType;
  readonly operators: Readonly<Record<string, OperatorOperand>>;
  readonly bare?: BareValueCapability;
  readonly acceptsMode: boolean;
  readonly componentName?: string;
  readonly enumValues?: readonly string[];
};

const ENUM_OPS = ['equals', 'in', 'notIn', 'not'] as const;

const OPERATORS_BY_SCALAR_TYPE: Record<string, readonly string[]> = {
  String: ['contains', 'startsWith', 'endsWith', 'equals', 'in', 'notIn', 'not'],
  Int: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  BigInt: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  Float: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  Decimal: ['equals', 'gt', 'gte', 'lt', 'lte', 'in', 'notIn', 'not'],
  DateTime: ['equals', 'gt', 'gte', 'lt', 'lte', 'not'],
  Boolean: ['equals', 'not'],
};

const NUMERIC_SCALAR_TYPES = new Set(['Int', 'BigInt', 'Float', 'Decimal']);

const LIST_OPERATORS: Readonly<Record<string, OperatorOperand>> = {
  equals: {
    valueKind: 'field',
    cardinality: 'many',
    nullable: true,
    nullableElement: false,
    fieldReference: false,
  },
  has: {
    valueKind: 'field',
    cardinality: 'one',
    nullable: true,
    nullableElement: false,
    fieldReference: false,
  },
  hasEvery: {
    valueKind: 'field',
    cardinality: 'many',
    nullable: false,
    nullableElement: false,
    fieldReference: false,
  },
  hasSome: {
    valueKind: 'field',
    cardinality: 'many',
    nullable: false,
    nullableElement: false,
    fieldReference: false,
  },
  isEmpty: {
    valueKind: 'boolean',
    cardinality: 'one',
    nullable: false,
    nullableElement: false,
    fieldReference: false,
  },
};

const buildScalarOperators = (
  operators: readonly string[],
): Readonly<Record<string, OperatorOperand>> =>
  mapValues(
    keyBy(operators),
    (op): OperatorOperand => ({
      valueKind: 'field',
      cardinality: isArrayFieldOperator(op) ? 'many' : 'one',
      nullable: isNullableFieldOperator(op),
      nullableElement: op === 'in',
      fieldReference: isFieldReferenceOperator(op),
    }),
  );

const SCALAR_OPERATORS_BY_TYPE: Record<
  string,
  Readonly<Record<string, OperatorOperand>>
> = mapValues(OPERATORS_BY_SCALAR_TYPE, buildScalarOperators);

const ENUM_OPERATORS = buildScalarOperators(ENUM_OPS);

const scalarValueType = (type: string): Exclude<FieldValueType, 'enum' | 'json'> => {
  if (type === 'Boolean') return 'boolean';
  if (NUMERIC_SCALAR_TYPES.has(type)) return 'number';
  return 'string';
};

// Single source of truth for per-field filter capabilities, consumed by both runtime
// `buildWhereClause` and OpenAPI/Zod `filterComponents` so schema and execution never drift.
export const fieldFilterCapability = (
  field: FieldEntry | FieldMapEntry,
): FieldFilterCapability | undefined => {
  if (field.kind === 'object') return undefined;

  if (field.kind === 'scalar' && field.type === 'Json') {
    if (field.isList) return undefined;
    return {
      kind: 'json',
      scalarType: 'Json',
      isList: false,
      valueType: 'json',
      operators: {},
      bare: { operator: 'equals', valueTypes: ['boolean', 'null'] },
      acceptsMode: false,
      componentName: 'Json',
    };
  }

  if (field.isList) {
    if (!dialect.supportsScalarListSearch) return undefined;
    if (field.kind === 'enum') {
      return {
        kind: 'enum',
        isList: true,
        valueType: 'enum',
        operators: LIST_OPERATORS,
        bare: { operator: 'has', valueTypes: ['enum', 'null'] },
        acceptsMode: false,
        enumValues: 'values' in field ? field.values : undefined,
      };
    }
    if (!(field.type in SCALAR_OPERATORS_BY_TYPE)) return undefined;
    const valueType = scalarValueType(field.type);
    return {
      kind: 'scalar',
      scalarType: field.type,
      isList: true,
      valueType,
      operators: LIST_OPERATORS,
      bare: { operator: 'has', valueTypes: [valueType, 'null'] },
      acceptsMode: false,
      componentName: `${field.type}List`,
    };
  }

  if (field.kind === 'enum') {
    return {
      kind: 'enum',
      isList: false,
      valueType: 'enum',
      operators: ENUM_OPERATORS,
      bare: { operator: 'equals', valueTypes: ['enum', 'null'] },
      acceptsMode: false,
      enumValues: 'values' in field ? field.values : undefined,
    };
  }

  const operators = SCALAR_OPERATORS_BY_TYPE[field.type];
  if (!operators) return undefined;
  const valueType = scalarValueType(field.type);
  return {
    kind: 'scalar',
    scalarType: field.type,
    isList: false,
    valueType,
    operators,
    bare: {
      operator: field.type === 'String' ? 'contains' : 'equals',
      valueTypes: [valueType, 'null'],
    },
    acceptsMode: field.type === 'String',
    componentName: field.type,
  };
};

export const validOperatorsForField = (field: FieldEntry | FieldMapEntry): readonly string[] => {
  const cap = fieldFilterCapability(field);
  return cap ? Object.keys(cap.operators) : [];
};

export const defaultOperatorForField = (field: FieldEntry | FieldMapEntry): string =>
  fieldFilterCapability(field)?.bare?.operator ?? 'equals';

export const isValidOperatorForField = (
  field: FieldEntry | FieldMapEntry,
  operator: string,
): boolean => {
  const cap = fieldFilterCapability(field);
  return Boolean(cap && Object.hasOwn(cap.operators, operator));
};
