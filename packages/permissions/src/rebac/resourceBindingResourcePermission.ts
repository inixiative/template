/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import {
  actorMayPerformActionOnOwner,
  integrationAdministering,
} from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';
import { resourceBindingTypeEntries } from '@template/shared/resourceBinding';
import { fieldIs } from '@template/shared/rules';

const isPublicBindingType: ActionRule = {
  any: resourceBindingTypeEntries
    .filter(({ type }) => type.artifact.readAccess === 'public')
    .map(({ targetModel, bindingType }) => ({
      all: [
        { rule: fieldIs('targetModel', targetModel) },
        { rule: fieldIs('bindingType', bindingType) },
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
