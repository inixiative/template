/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import { Operator } from '@inixiative/json-rules';
import { actorMayPerformActionOnResource } from '@template/permissions/rebac/rebacSchemaRules';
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
    manage: {
      any: [
        actorMayPerformActionOnResource('User', 'operate'),
        actorMayPerformActionOnResource('Organization', 'manage'),
        actorMayPerformActionOnResource('Space', 'manage'),
      ],
    },
    create: 'manage',
    delete: 'manage',
    read: {
      any: [
        'manage',
        isPublicBindingType,
        actorMayPerformActionOnResource('User', 'read'),
        actorMayPerformActionOnResource('Organization', 'read'),
        actorMayPerformActionOnResource('Space', 'read'),
      ],
    },
  },
};
