import { type FieldEntry, modelOf } from '@inixiative/field-map';
import { HookTiming, type ModelName, registerDbHook } from '@template/db';
import { prismaMap } from '@template/db/generated/prismaMap';
import { unset } from 'lodash-es';
import {
  fieldsRefusedAfterCreate,
  immutableFieldsForModel,
} from '#/hooks/immutableFields/registry';
import { UPDATE_AND_UPSERT_ACTIONS } from '#/hooks/shared/hookRows';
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
  for (const field of immutableFieldsForModel(model)) {
    unset(obj, field);
  }
};

const processArgs = (args: unknown, model: ModelName): void => {
  const record = args as Record<string, unknown> | null;
  if (record?.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
    stripFromObject(record.data as Record<string, unknown>, model);
  }
  if (record?.update && typeof record.update === 'object' && !Array.isArray(record.update)) {
    stripFromObject(record.update as Record<string, unknown>, model);
  }
};

export const registerImmutableFieldsHook = () => {
  registerDbHook(
    'immutableFields',
    '*',
    HookTiming.before,
    UPDATE_AND_UPSERT_ACTIONS,
    async ({ model, args }) => processArgs(args, model),
  );
};
