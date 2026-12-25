/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz
 * @uses none
 */
import { kindRules } from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';

const performOnResource = (action: string, kinds?: readonly string[]): ActionRule =>
  kindRules.ruleActionThroughEachKind('db:BillingResource', 'resourceModel', action, kinds);

export const billingResourceResourcePermission: ResourcePermission = {
  actions: {
    create: { all: [{ rel: 'billingAccount', action: 'operate' }, 'manage'] },
    manage: {
      any: [
        performOnResource('manage'),
        performOnResource('operate', ['OrganizationUser', 'SpaceUser']),
      ],
    },
    delete: { any: ['manage', { rel: 'billingAccount', action: 'manage' }] },
    read: { any: ['manage', { rel: 'billingAccount', action: 'read' }, performOnResource('read')] },
  },
};
