/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { resolveRef } from '@template/sdk/lenses/resolveRef';
import type { SdkSchema } from '@template/sdk/lenses/sdkSchema';
import openApiSpec from '@template/sdk/openapi.gen.json';
import { parseOrderByStrings } from '@template/shared/orderBy';
import {
  FILTER_SOURCE_KINDS,
  FILTER_SOURCE_OPENAPI_KEY,
  type FilterSourceKind,
} from '@template/shared/rules';
import { uniqMap } from '@template/shared/utils/uniqMap';

export type EnumFilter = {
  field: string;
  values: string[];
  operators: ['in', 'notIn'] | ['hasSome', 'hasEvery'];
};

export type SourceFilter = {
  field: string;
  kind: FilterSourceKind;
};

export type ListFieldsFromOpenApi = {
  searchableFields?: string[];
  orderableFields?: string[];
  enumFilters?: EnumFilter[];
  sourceFilters?: SourceFilter[];
};

type SpecNode = SdkSchema & {
  readonly $ref?: string;
  readonly anyOf?: readonly SpecNode[];
  readonly properties?: { readonly [key: string]: SpecNode };
  readonly items?: SpecNode;
};

type SpecParameter = { readonly name?: string; readonly schema?: SpecNode };

type SpecOperation = {
  readonly operationId?: string;
  readonly parameters?: readonly SpecParameter[];
};

type Spec = {
  readonly paths?: { readonly [path: string]: { readonly [method: string]: SpecOperation } };
};

const spec = openApiSpec as Spec;

const stringValues = (values: SdkSchema['enum']): string[] | undefined =>
  values?.filter((v): v is string => typeof v === 'string');

const RELATION_KEYS = new Set(['some', 'every', 'none']);

const enumOperatorsOf = (leaf: SpecNode): EnumFilter['operators'] | undefined => {
  const arms = leaf.anyOf ? leaf.anyOf.map(resolveRef) : [leaf];
  const operatorProperties = arms.find((arm) => arm?.properties)?.properties;
  if (!operatorProperties) return undefined;
  if ('in' in operatorProperties && 'notIn' in operatorProperties) return ['in', 'notIn'];
  if ('hasSome' in operatorProperties && 'hasEvery' in operatorProperties)
    return ['hasSome', 'hasEvery'];
  return undefined;
};

// Enum leaves carry a bare `{ enum: [...] }` arm (the clean narrowed set); fall back to
// the operator arm's `in.items.enum` / `equals.enum` (stripping equals' trailing null).
const enumValuesOf = (leaf: SpecNode): string[] | undefined => {
  // Not a castArray: the array branch resolves refs, the fallback is the leaf itself.
  const fallback: (SpecNode | undefined)[] = [leaf];
  const arms = leaf.anyOf ? leaf.anyOf.map(resolveRef) : fallback;
  const bareEnum = arms.find((a) => Array.isArray(a?.enum));
  if (bareEnum) return stringValues(bareEnum.enum);
  const op = arms.find((a) => a?.properties);
  const fromIn = op?.properties?.in?.items?.enum;
  if (Array.isArray(fromIn)) return stringValues(fromIn);
  return stringValues(op?.properties?.equals?.enum);
};

const filterSourceKindOf = (leaf: SpecNode): FilterSourceKind | undefined => {
  const kind = leaf[FILTER_SOURCE_OPENAPI_KEY]?.kind;
  return kind && (FILTER_SOURCE_KINDS as readonly string[]).includes(kind) ? kind : undefined;
};

const walkSearchFields = (
  schema: SpecNode | undefined,
  prefix: string,
  out: { searchable: string[]; enums: EnumFilter[]; sources: SourceFilter[] },
): void => {
  const props = resolveRef(schema)?.properties;
  if (!props) return;

  for (const [key, raw] of Object.entries(props)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const child = resolveRef(raw);

    if (child?.anyOf) {
      out.searchable.push(path);
      const values = enumValuesOf(child);
      const operators = values ? enumOperatorsOf(child) : undefined;
      if (values && operators) out.enums.push({ field: path, values, operators });
      const sourceKind = filterSourceKindOf(child);
      if (sourceKind) out.sources.push({ field: path, kind: sourceKind });
      continue;
    }

    const childProps = child?.properties;
    if (!childProps) continue;
    if (Object.keys(childProps).some((k) => RELATION_KEYS.has(k))) {
      walkSearchFields(childProps.some, path, out);
    } else {
      walkSearchFields(child, path, out);
    }
  }
};

// orderBy is an enum (or array) of `<field>:asc|desc` — strip direction to unique fields.
const extractOrderableFields = (schema: SpecNode): string[] => {
  const resolved = resolveRef(schema);
  for (const variant of resolved?.anyOf ?? [resolved]) {
    const values = stringValues(variant?.enum ?? variant?.items?.enum);
    if (values) return uniqMap(parseOrderByStrings(values), ({ field }) => field);
  }
  return [];
};

export const fieldsFromOpenApiOperation = (
  path: string,
  method: string = 'get',
): ListFieldsFromOpenApi => {
  const operation = spec.paths?.[path]?.[method.toLowerCase()];
  if (!operation) return {};

  const params = operation.parameters ?? [];
  const searchFields = params.find((p) => p.name === 'searchFields');
  const orderBy = params.find((p) => p.name === 'orderBy');

  const out = {
    searchable: [] as string[],
    enums: [] as EnumFilter[],
    sources: [] as SourceFilter[],
  };
  if (searchFields?.schema) walkSearchFields(searchFields.schema, '', out);

  return {
    searchableFields: out.searchable,
    orderableFields: orderBy?.schema ? extractOrderableFields(orderBy.schema) : [],
    enumFilters: out.enums,
    sourceFilters: out.sources,
  };
};

export const fieldsFromOpenApiOperationId = (operationId: string): ListFieldsFromOpenApi => {
  for (const [path, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (operation?.operationId === operationId) return fieldsFromOpenApiOperation(path, method);
    }
  }
  return {};
};
