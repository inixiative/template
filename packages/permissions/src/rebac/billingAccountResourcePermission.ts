/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz
 * @uses none
 */
import { Operator } from '@inixiative/json-rules';
import {
  actorMayPerformActionOnOwner,
  integrationAdministering,
} from '@template/permissions/rebac/rebacSchemaRules';
import type { ResourcePermission } from '@template/permissions/rebac/types';

export const billingAccountResourcePermission: ResourcePermission = {
  actions: {
    create: integrationAdministering.create,
    manage: integrationAdministering.manage,
    delete: 'manage',
    operate: {
      any: [
        'manage',
        {
          all: [
            { rule: { field: 'isShared', operator: Operator.equals, value: true } },
            actorMayPerformActionOnOwner('operate', '', ['Organization', 'Space']),
          ],
        },
      ],
    },
    read: 'operate',
  },
};
