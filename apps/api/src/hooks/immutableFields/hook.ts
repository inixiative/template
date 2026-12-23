import { type FieldEntry, modelOf } from '@inixiative/field-map';
import { readOwnPath } from '@inixiative/json-rules';
import { type HookOptions, HookTiming, type ModelName, registerDbHook } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { isEqualValue } from '@template/shared/utils/isEqualValue';
import {
  fieldsRefusedAfterCreate,
  immutableFieldsForModel,
  pathsRefusedOnceSet,
} from '#/hooks/immutableFields/registry';
import {
  changedPairs,
  UPDATE_AND_UPSERT_ACTIONS,
  updateDataBeingWritten,
} from '#/hooks/shared/hookRows';
import { makeError } from '#/lib/errors';

const relationBackedByRefusedField = (
  model: ModelName,
  obj: Record<string, unknown>,
  refusedFields: readonly string[],
): string | undefined => {
  if (!refusedFields.length) return undefined;
  const fields: Record<string, FieldEntry> = modelOf(prismaMap, model)?.fields ?? {};
  for (const [relationName, def] of Object.entries(fields)) {
    if (obj[relationName] === undefined) continue;
    if (def.kind !== 'object' || def.isList || !def.fromFields?.length) continue;
    const refusedFk = def.fromFields.find((fk: string) => refusedFields.includes(fk));
    if (refusedFk) return refusedFk;
  }
  return undefined;
};

const stripFromObject = (obj: Record<string, unknown>, model: ModelName): void => {
  const refusedFields = fieldsRefusedAfterCreate(model);
  const refused =
    refusedFields.find((field) => obj[field] !== undefined) ??
    relationBackedByRefusedField(model, obj, refusedFields);
  if (refused)
    throw makeError({ status: 422, message: `${model}.${refused} cannot change after create` });
  for (const field of immutableFieldsForModel(model)) delete obj[field];
};

const refuseChangeToPathsOnceSet = (options: HookOptions): void => {
  const paths = pathsRefusedOnceSet(options.model);
  if (!paths.length) return;
  for (const { result, previous } of changedPairs(options)) {
    if (!result || !previous) continue;
    const changedPath = paths.find((path) => {
      const held = readOwnPath(previous, path);
      return held != null && !isEqualValue(readOwnPath(result, path), held);
    });
    if (changedPath)
      throw makeError({
        status: 422,
        message: `${options.model}.${changedPath} cannot change once set`,
      });
  }
};

export const registerImmutableFieldsHook = () => {
  registerDbHook(
    'immutableFields',
    '*',
    HookTiming.before,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options) => {
      const updateData = updateDataBeingWritten(options);
      if (updateData) stripFromObject(updateData, options.model);
    },
  );
  registerDbHook(
    'immutableFields:refuseOnceSet',
    '*',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options) => refuseChangeToPathsOnceSet(options),
  );
};
