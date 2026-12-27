/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { BindableOwnerModel } from '@template/db/registries/polymorphicAxisPointsAt';
import { modelOfResource } from '@template/db/utils/modelNames';
import { relationsToTenantOnParties } from '@template/db/utils/tenantRowsAbove';
import { StandardAction } from '@template/permissions/client';
import type { RelationCheck } from '@template/permissions/rebac/types';
import { isPlainObject } from 'es-toolkit';

const standardActions: readonly string[] = Object.values(StandardAction);

const isStandardActionRelationCheck = (part: unknown): part is RelationCheck =>
  isPlainObject(part) &&
  typeof (part as RelationCheck).rel === 'string' &&
  typeof (part as RelationCheck).action === 'string' &&
  standardActions.includes((part as RelationCheck).action);

const ownPartiesOf = (tenantModel: BindableOwnerModel, resource: string): string[] =>
  relationsToTenantOnParties(modelOfResource(resource), tenantModel);

const partsOf = (rule: unknown): readonly unknown[] => {
  if (isPlainObject(rule) && Array.isArray((rule as { all?: unknown }).all)) {
    return (rule as { all: unknown[] }).all;
  }
  return [rule];
};

const ownPartyRelationsIn = (ownParties: readonly string[], rule: unknown): string[] => {
  if (!ownParties.length) return [];
  const matched = new Set<string>();
  for (const part of partsOf(rule)) {
    if (isStandardActionRelationCheck(part) && ownParties.includes(part.rel)) {
      matched.add(part.rel);
    }
  }
  return [...matched];
};

/** Distinct relations on `tenantModel`'s own parties of `resource` checked alone or in the rule's own `all`. */
export const ownPartyRelationsOf = (
  tenantModel: BindableOwnerModel,
  resource: string,
  rule: unknown,
): string[] => ownPartyRelationsIn(ownPartiesOf(tenantModel, resource), rule);

/** Why a tenant's rule for a record with parties is refused: it holds no check on one of that tenant's own parties. Undefined when it does, or the record has none. */
export const reasonRuleIsOffItsOwnParty = (
  tenantModel: BindableOwnerModel,
  resource: string,
  rule: unknown,
): string | undefined => {
  const ownParties = ownPartiesOf(tenantModel, resource);
  if (!ownParties.length || ownPartyRelationsIn(ownParties, rule).length > 0) return undefined;
  const checks = ownParties.map((relation) => `{ rel: '${relation}', action }`).join(' or ');
  return `a ${tenantModel}'s rule here holds a check on its own party, asking read, operate, manage or own: ${checks}`;
};
