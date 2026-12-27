/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import { partyIs } from '@template/db/registries/partyConditions';
import {
  actorMayPerformActionOnOwner,
  integrationAdministering,
  kindRules,
} from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';
import { resourceBindingTypeEntries } from '@template/shared/resourceBinding';
import { fieldIs } from '@template/shared/rules';

const isPublicBindingType: ActionRule = {
  any: resourceBindingTypeEntries
    .filter(({ type }) => type.artifact.readAccess === 'public')
    .map(({ targetModel, bindingType }) => ({
      all: [
        { rule: partyIs('target', targetModel) },
        { rule: fieldIs('bindingType', bindingType) },
      ],
    })),
};

const actorMayActOnTarget: ActionRule = kindRules.ruleForEachKind(
  'db:ResourceBinding',
  'targetModel',
  {
    User: { rel: 'targetUser', action: 'operate' },
    OrganizationUser: { rel: 'targetOrganizationUser', action: 'operate' },
    SpaceUser: { rel: 'targetSpaceUser', action: 'operate' },
    Organization: { rel: 'targetOrganization', action: 'manage' },
    Space: { rel: 'targetSpace', action: 'manage' },
  },
);

export const resourceBindingResourcePermission: ResourcePermission = {
  actions: {
    create: integrationAdministering.create,
    bindToTarget: actorMayActOnTarget,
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
