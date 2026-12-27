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
import { resourceBindingTypeEntries } from '@template/shared/resourceBinding';

const isPublicBindingType: ActionRule = {
  any: resourceBindingTypeEntries
    .filter(({ type }) => type.artifact.readAccess === 'public')
    .map(({ targetModel, bindingType }) => ({
      all: [
        { rule: { field: 'targetModel', operator: Operator.equals, value: targetModel } },
        { rule: { field: 'bindingType', operator: Operator.equals, value: bindingType } },
      ],
    })),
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
