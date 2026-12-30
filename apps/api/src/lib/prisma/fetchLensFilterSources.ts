/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import {
  bindLens,
  getLensRoot,
  type LensNarrowing,
  listLensBindings,
  type RuleValue,
  type SourceOption,
  toSourceQueries,
} from '@inixiative/json-rules';
import { fetchSourceValues, type ModelName, toAccessor } from '@template/db';
import { uniq, uniqBy, zipObject } from 'es-toolkit';
import type { Context } from 'hono';
import { makeError } from '#/lib/errors';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import type { AppEnv } from '#/types/appEnv';

export type FilterSourceEntry = {
  key: string;
  options: readonly SourceOption[];
};

const filterKeyFor = (rootModel: string, path: string, field: string): string => {
  const prefix = `${rootModel}.`;
  const relationPath = path.startsWith(prefix) ? path.slice(prefix.length) : '';
  return relationPath ? `${relationPath}.${field}` : field;
};

export const fetchLensFilterSources = async (
  c: Context<AppEnv>,
  lens: LensNarrowing,
  options?: { bindings?: Record<string, RuleValue> },
): Promise<{ sources: FilterSourceEntry[] }> => {
  const required = listLensBindings(lens);
  const missing = required.filter((name) => options?.bindings?.[name] === undefined);
  if (missing.length) {
    throw makeError({
      status: 500,
      message: `fetchLensFilterSources: lens requires bindings not provided: ${missing.join(', ')}`,
    });
  }

  const bound = bindLens(lens, options?.bindings ?? {});
  const rootModel = getLensRoot(bound).model;
  const models = uniq(toSourceQueries(bound).map((query) => query.model as ModelName));
  const wheres = await Promise.all(
    models.map((model) => fetchAdmittedRecordsWhere(c, toAccessor(model), 'read')),
  );
  const whereByModel = zipObject(models, wheres);

  const values = await fetchSourceValues(bound, { whereByModel });
  return {
    sources: values.map((entry) => ({
      key: filterKeyFor(rootModel, entry.path, entry.field),
      options: uniqBy(entry.options, ({ value }) => value),
    })),
  };
};
