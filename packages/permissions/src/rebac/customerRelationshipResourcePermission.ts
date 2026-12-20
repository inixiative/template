/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz, feature:customerRelationship
 * @uses none
 */
import { chainedStandardActions, kindRules } from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';

const eitherParty = (action: string): ActionRule => ({
  any: ['customerModel', 'providerModel'].map((side) =>
    kindRules.ruleActionThroughEachKind('db:CustomerRelationship', side, action),
  ),
});

export const customerRelationshipResourcePermission: ResourcePermission = {
  actions: chainedStandardActions({
    own: eitherParty('own'),
    manage: eitherParty('manage'),
    operate: eitherParty('operate'),
    read: eitherParty('read'),
  }),
};
