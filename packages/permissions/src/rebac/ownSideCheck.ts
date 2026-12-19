/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import type { BindableOwnerModel } from '@template/db/registries/polymorphicAxisPointsAt';
import { modelOfResource } from '@template/db/utils/modelNames';
import { relationsToTenantOnSides } from '@template/db/utils/tenantRowsAbove';
import { StandardAction } from '@template/permissions/client';
import { isPlainObject } from 'lodash-es';

const standardActions: readonly string[] = Object.values(StandardAction);

type StandardActionRelationCheck = { rel: string; action: string };

const isStandardActionRelationCheck = (part: unknown): part is StandardActionRelationCheck =>
  isPlainObject(part) &&
  typeof (part as StandardActionRelationCheck).rel === 'string' &&
  standardActions.includes((part as StandardActionRelationCheck).action);

const ownSidesOf = (tenantModel: BindableOwnerModel, resource: string): string[] =>
  relationsToTenantOnSides(modelOfResource(resource), tenantModel);

const partsOf = (rule: unknown): readonly unknown[] => {
  if (isPlainObject(rule) && Array.isArray((rule as { all?: unknown }).all)) {
    return (rule as { all: unknown[] }).all;
  }
  return [rule];
};

const ownSideRelationsIn = (ownSides: readonly string[], rule: unknown): string[] => {
  if (!ownSides.length) return [];
  const matched = new Set<string>();
  for (const part of partsOf(rule)) {
    if (isStandardActionRelationCheck(part) && ownSides.includes(part.rel)) {
      matched.add(part.rel);
    }
  }
  return [...matched];
};

/** Distinct relations on `tenantModel`'s own sides of `resource` checked alone or in the rule's own `all`. */
export const ownSideRelationsOf = (
  tenantModel: BindableOwnerModel,
  resource: string,
  rule: unknown,
): string[] => ownSideRelationsIn(ownSidesOf(tenantModel, resource), rule);

/** Why a tenant's rule for a record with sides is refused: it holds no check on one of that tenant's own sides. Undefined when it does, or the record has none. */
export const reasonRuleIsOffItsOwnSide = (
  tenantModel: BindableOwnerModel,
  resource: string,
  rule: unknown,
): string | undefined => {
  const ownSides = ownSidesOf(tenantModel, resource);
  if (!ownSides.length || ownSideRelationsIn(ownSides, rule).length > 0) return undefined;
  const checks = ownSides.map((relation) => `{ rel: '${relation}', action }`).join(' or ');
  return `a ${tenantModel}'s rule here holds a check on its own side, asking read, operate, manage or own: ${checks}`;
};
