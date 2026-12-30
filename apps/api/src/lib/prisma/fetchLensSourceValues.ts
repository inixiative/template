/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:authz
 */
import {
  bindLens,
  type LensNarrowing,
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

export const fetchLensSourceValues = async (
  c: Context<AppEnv>,
  lens: LensNarrowing,
  options?: { bindings?: Record<string, RuleValue> },
): Promise<SourceValues[]> => {
  const required = listLensBindings(lens);
  const missing = required.filter((name) => options?.bindings?.[name] === undefined);
  if (missing.length) {
    throw makeError({
      status: 500,
      message: `fetchLensSourceValues: lens requires bindings not provided: ${missing.join(', ')}`,
    });
  }

  const bound = bindLens(lens, options?.bindings ?? {});
  const models = uniq(toSourceQueries(bound).map((query) => query.model as ModelName));
  const wheres = await Promise.all(
    models.map((model) => fetchAdmittedRecordsWhere(c, toAccessor(model), 'read')),
  );
  const whereByModel = zipObject(models, wheres);

  return fetchSourceValues(bound, { whereByModel });
};
