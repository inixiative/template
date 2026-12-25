/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses primitive:errors
 */
import { makeError } from '#/lib/errors';

export type RelationConnectInput = {
  connect?: { id?: string };
  create?: unknown;
  connectOrCreate?: unknown;
};

/** The id a create row names for a relation: its foreign key, else a nested `connect` by id. */
export const extractRelationId = (
  model: string,
  directId: string | null | undefined,
  nested: RelationConnectInput | undefined,
  fieldLabel: string,
): string | undefined => {
  if (typeof directId === 'string' && directId.length > 0) return directId;
  if (!nested) return undefined;
  if (nested.create !== undefined || nested.connectOrCreate !== undefined)
    throw makeError({
      status: 422,
      message: `${model} requires an existing ${fieldLabel}; nested create/connectOrCreate is not allowed`,
    });
  if (typeof nested.connect?.id === 'string' && nested.connect.id.length > 0)
    return nested.connect.id;
  throw makeError({
    status: 422,
    message: `${model} ${fieldLabel} must reference an existing record by id`,
  });
};
