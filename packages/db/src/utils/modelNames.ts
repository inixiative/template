/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { endpointKey, parseEndpointKey } from '@inixiative/json-rules';
import { Prisma as PrismaBrowser } from '@template/db/generated/client/browser';
import type { Prisma } from '@template/db/generated/client/client';
import { identity, keyBy, lowerFirst, upperFirst } from 'es-toolkit';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type ModelName = Prisma.ModelName;

export type AccessorName = Uncapitalize<ModelName>;

export type ModelTypeMap = { [K in ModelName]: Prisma.TypeMap['model'][K]['payload']['scalars'] };

export type ModelNameFromAccessor<A extends AccessorName> = Extract<ModelName, Capitalize<A>>;

// ─────────────────────────────────────────────────────────────────────────────
// PascalCase (ModelName) utilities
// ─────────────────────────────────────────────────────────────────────────────

export const ModelNames = PrismaBrowser.ModelName;

export const modelNames = Object.values(PrismaBrowser.ModelName);

const modelNameSet = new Set<string>(modelNames);

export const isModelName = (value: string): value is ModelName => modelNameSet.has(value);

export const toModelName = (model: string): ModelName => {
  const modelName = upperFirst(model);
  if (!isModelName(modelName)) throw new Error(`Unknown model '${model}'`);
  return modelName;
};

// ─────────────────────────────────────────────────────────────────────────────
// camelCase (AccessorName) utilities
// ─────────────────────────────────────────────────────────────────────────────

type AccessorTypeMap = { [K in ModelName as Uncapitalize<K>]: Uncapitalize<K> };

export const AccessorNames: AccessorTypeMap = keyBy(
  modelNames.map(lowerFirst),
  identity,
) as AccessorTypeMap;

export const accessorNames = Object.values(AccessorNames);

const accessorNameSet = new Set<string>(accessorNames);

export const isAccessorName = (value: string): value is AccessorName => accessorNameSet.has(value);

export const toAccessor = (model: string): AccessorName => {
  const accessor = lowerFirst(model);
  if (!isAccessorName(accessor)) throw new Error(`Unknown model '${model}'`);
  return accessor;
};

// ─────────────────────────────────────────────────────────────────────────────
// Permission resource names (`db:Model`)
// ─────────────────────────────────────────────────────────────────────────────

export const resourceOfModel = (model: string): string =>
  endpointKey({ fieldMap: 'db', model: toModelName(model) });

export const modelOfResource = (resource: string): ModelName =>
  toModelName(parseEndpointKey(resource, 'db').modelName);

export const accessorOfResource = (resource: string): AccessorName =>
  toAccessor(modelOfResource(resource));
