/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz, primitive:routeTemplates
 */
import {
  bindLens,
  listLensBindings,
  type RuleValue,
  type SourceValues,
  toSourceQueries,
} from '@inixiative/json-rules';
import { fetchSourceValues, type ModelName, toAccessor } from '@template/db';
import { uniq, zipObject } from 'es-toolkit';
import type { Context } from 'hono';
import { makeError } from '#/lib/errors';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import type { AppEnv } from '#/types/appEnv';

export type FetchRouteLensSourcesOptions = {
  bindings?: Record<string, RuleValue>;
};

export const fetchRouteLensSources = async (
  c: Context<AppEnv>,
  options?: FetchRouteLensSourcesOptions,
): Promise<SourceValues[]> => {
  const declared = c.get('sourcesLens');
  if (!declared) {
    throw makeError({
      status: 500,
      message:
        'fetchRouteLensSources: route must declare a sourcesLens (readLensSourcesRoute(listRoute)).',
    });
  }

  const required = listLensBindings(declared);
  const missing = required.filter((name) => options?.bindings?.[name] === undefined);
  if (missing.length) {
    throw makeError({
      status: 500,
      message: `fetchRouteLensSources: lens requires bindings not provided: ${missing.join(', ')}`,
    });
  }

  const lens =
    required.length || options?.bindings ? bindLens(declared, options?.bindings ?? {}) : declared;
  const models = uniq(toSourceQueries(lens).map((query) => query.model as ModelName));
  const wheres = await Promise.all(
    models.map((model) => fetchAdmittedRecordsWhere(c, toAccessor(model), 'read')),
  );
  const whereByModel = zipObject(models, wheres);

  return fetchSourceValues(lens, { whereByModel });
};
