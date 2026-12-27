/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:routeTemplates
 */
import { fieldAtPath, isScalarField, modelOf } from '@inixiative/field-map';
import { type LensNarrowing, lensVisit } from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { isCursorOrderableField, omitSensitiveFieldsAndForeignKeys } from '@template/db/lens';
import { sensitiveFieldsOf } from '@template/db/registries/sensitiveFields';
import { parseOrderByString } from '@template/shared/orderBy';
import { castArray } from '@template/shared/utils/castArray';
import { uniqBy } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import type { SortKey } from '#/lib/paginate/keysetCursor';

type ProjectionOptions = {
  omit?: unknown;
  select?: unknown;
};

type BuildCursorOrderByOptions = {
  model: string;
  filterLens: LensNarrowing;
  superadmin: boolean;
  projection: ProjectionOptions;
  callerOrderBy?: unknown;
  defaultOrderBy?: unknown;
  clientOrderBy?: string[];
};

const isOmittedByProjection = (key: string, { omit, select }: ProjectionOptions): boolean => {
  const omitMap = omit as Record<string, unknown> | undefined;
  if (omitMap && omitMap[key] === true) return true;
  const selectMap = select as Record<string, unknown> | undefined;
  if (selectMap && selectMap[key] !== true) return true;
  return false;
};

const normalizeChain = (orderBy: unknown): SortKey[] => {
  if (!orderBy) return [];
  const entries = castArray(orderBy) as Record<string, unknown>[];
  const chain: SortKey[] = [];
  for (const entry of entries) {
    const key = Object.keys(entry)[0];
    if (!key) continue;
    const dir = entry[key];
    if (dir === 'asc' || dir === 'desc') chain.push([key, dir]);
  }
  return chain;
};

// why: a keyset chain must end in a non-null unique column — read the model's @id off prismaMap
const primaryKeysOf = (model: string): string[] =>
  Object.entries(modelOf(prismaMap, model)?.fields ?? {})
    .filter(([, field]) => isScalarField(field) && field.isId && field.isRequired)
    .map(([name]) => name);

const withTotalOrder = (model: string, chain: SortKey[]): SortKey[] => {
  const lastKey = chain[chain.length - 1]?.[0];
  const lastField = lastKey ? fieldAtPath(prismaMap, model, lastKey) : undefined;
  if (lastField && isScalarField(lastField) && lastField.isId && lastField.isRequired) return chain;

  const [primaryKey, ...rest] = primaryKeysOf(model);
  if (!primaryKey || rest.length > 0) {
    throw makeError({
      status: 500,
      message: `cursorPaginate: ${model} has no single non-null @id column to anchor the keyset - pin its primary key via options.orderBy.`,
    });
  }

  return chain.some(([key]) => key === primaryKey) ? chain : [...chain, [primaryKey, 'asc']];
};

const parseCursorClientOrderBy = ({
  model,
  filterLens,
  superadmin,
  projection,
  clientOrderBy,
}: Pick<
  BuildCursorOrderByOptions,
  'model' | 'filterLens' | 'superadmin' | 'projection' | 'clientOrderBy'
>): SortKey[] => {
  if (!clientOrderBy?.length) return [];
  const sensitive = new Set(sensitiveFieldsOf(model));
  const rootLensFields = superadmin
    ? undefined
    : (lensVisit(omitSensitiveFieldsAndForeignKeys(filterLens), '')?.fields ?? {});

  const chain: SortKey[] = [];
  for (const raw of clientOrderBy) {
    const parsed = parseOrderByString(raw);
    if (!parsed) {
      throw makeError({ status: 400, message: `Invalid orderBy entry: "${raw}"` });
    }
    const { field: key, direction } = parsed;
    const field = !key.includes('.') ? fieldAtPath(prismaMap, model, key) : undefined;
    if (!isCursorOrderableField(field)) {
      throw makeError({
        status: 400,
        message: `Cannot cursor-sort by "${key}": cursor pagination requires a required root orderable scalar column`,
      });
    }
    // why: cursor tokens serialize boundary values in base64url, so sensitive columns never enter a cursor even for superadmin
    if (sensitive.has(key) || (rootLensFields && !rootLensFields[key])) {
      throw makeError({
        status: 400,
        message: `Field "${key}" is not sortable on this endpoint`,
      });
    }
    if (isOmittedByProjection(key, projection)) {
      throw makeError({
        status: 400,
        message: `Cannot cursor-sort by "${key}": column is not selected in this query`,
      });
    }
    chain.push([key, direction]);
  }
  return chain;
};

export const buildCursorOrderBy = ({
  model,
  filterLens,
  superadmin,
  projection,
  callerOrderBy,
  defaultOrderBy,
  clientOrderBy,
}: BuildCursorOrderByOptions): SortKey[] => {
  const clientChain = parseCursorClientOrderBy({
    model,
    filterLens,
    superadmin,
    projection,
    clientOrderBy,
  });
  const combined = uniqBy(
    [
      ...normalizeChain(callerOrderBy),
      ...clientChain,
      ...(clientChain.length === 0 ? normalizeChain(defaultOrderBy) : []),
    ],
    ([key]) => key,
  );
  const chain = withTotalOrder(model, combined);
  for (const [key] of chain) {
    if (isOmittedByProjection(key, projection)) {
      throw makeError({
        status: 500,
        message: `cursorPaginate: sort key "${key}" is excluded by select/omit and cannot mint a cursor`,
      });
    }
  }
  return chain;
};
