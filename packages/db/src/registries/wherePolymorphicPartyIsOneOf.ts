/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { polymorphicAxis } from '@template/db/registries/falsePolymorphism';
import { requiredPolymorphicFkColumn } from '@template/db/registries/polymorphicAxisPointsAt';
import type { ModelName } from '@template/db/utils/modelNames';
import { castArray } from '@template/shared/utils/castArray';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { mapKeys, mapValues } from 'es-toolkit';

/** An owner by the models it is keyed on: `{ Organization: id, Space: null, User: null }` is the organization alone. */
export type OwnerIdsByModel = Partial<Record<ModelName, string | null>>;

/** A row the party points at, or an owner whose columns the party carries (itself or a delegate that carries them). */
export type PolymorphicPartyMatch = ModelRow | { ownerIdsByModel: OwnerIdsByModel };

const ownerIdsArm = (model: ModelName, partyField: string, ownerIdsByModel: OwnerIdsByModel) =>
  mapValues(
    mapKeys(ownerIdsByModel, (_, ownerModel) =>
      requiredPolymorphicFkColumn(model, partyField, ownerModel),
    ),
    (id) => id ?? null,
  );

const partyArms = (model: ModelName, partyField: string, matches: PolymorphicPartyMatch[]) => {
  const { dualPolymorphismId } = polymorphicAxis(model, partyField);
  const idsByModel = new Map<string, Set<string>>();
  const arms: Record<string, unknown>[] = [];
  for (const match of matches) {
    if ('ownerIdsByModel' in match)
      arms.push(ownerIdsArm(model, partyField, match.ownerIdsByModel));
    else idsByModel.set(match.model, (idsByModel.get(match.model) ?? new Set()).add(match.id));
  }
  const rowArms = [...idsByModel].map(([rowModel, ids]) => ({
    [partyField]: rowModel,
    [dualPolymorphismId ?? requiredPolymorphicFkColumn(model, partyField, rowModel)]: {
      in: [...ids],
    },
  }));
  return [...rowArms, ...arms];
};

export const wherePolymorphicPartyIsOneOf = (
  model: ModelName,
  partyFields: string | string[],
  matches: PolymorphicPartyMatch[],
): Record<string, unknown> => {
  const arms = castArray(partyFields).flatMap((partyField) =>
    partyArms(model, partyField, matches),
  );
  return arms.length === 1 ? arms[0]! : { OR: arms };
};
