/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import { andCondition, type Condition, orCondition } from '@inixiative/json-rules';
import type { ActorGrant, ActorRequirement } from '@inixiative/permissions';

export const grantsOfActorRequirement = (requirement: ActorRequirement): ActorGrant[] => {
  if (typeof requirement === 'boolean') return [];
  if ('grant' in requirement) return [requirement.grant];
  if ('rule' in requirement) return [];
  if ('any' in requirement) return requirement.any.flatMap(grantsOfActorRequirement);
  if ('all' in requirement) return requirement.all.flatMap(grantsOfActorRequirement);
  const exhaustive: never = requirement;
  throw new Error(`Unhandled ActorRequirement branch: ${String(exhaustive)}`);
};

export const grantFreeConditionOfActorRequirement = (requirement: ActorRequirement): Condition => {
  if (typeof requirement === 'boolean') return requirement;
  if ('grant' in requirement) return false;
  if ('rule' in requirement) return requirement.rule;
  if ('any' in requirement)
    return orCondition(requirement.any.map(grantFreeConditionOfActorRequirement));
  if ('all' in requirement)
    return andCondition(requirement.all.map(grantFreeConditionOfActorRequirement));
  const exhaustive: never = requirement;
  throw new Error(`Unhandled ActorRequirement branch: ${String(exhaustive)}`);
};
