/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import { Operator } from '@inixiative/json-rules';
import {
  actorMayPerformActionOnOwner,
  integrationAdministering,
} from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';
import { publicResourceBindingTypes } from '@template/shared/resourceBinding';

const isPublicBindingType: ActionRule = {
  rule: {
    field: 'bindingType',
    operator: Operator.in,
    value: [...publicResourceBindingTypes],
  },
};

export const resourceBindingResourcePermission: ResourcePermission = {
  actions: {
    create: integrationAdministering.create,
    manage: integrationAdministering.manage,
    delete: integrationAdministering.delete,
    read: {
      any: [
        'manage',
        isPublicBindingType,
        actorMayPerformActionOnOwner('read', '', ['User', 'Organization', 'Space']),
        actorMayPerformActionOnOwner('own', '', ['OrganizationUser', 'SpaceUser']),
      ],
    },
  },
};
