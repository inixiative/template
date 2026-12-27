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
  rowIsThereAnd,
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

// Changing or removing what is bound to a space takes permission on the space, as binding it did.
const actorMayManageTargetSpace: ActionRule = {
  any: [
    rowIsThereAnd('id', fieldIs('targetModel', null)),
    kindRules.ruleForEachKind('db:ResourceBinding', 'targetModel', {
      User: true,
      OrganizationUser: true,
      SpaceUser: true,
      Organization: true,
      Space: { rel: 'targetSpace', action: 'manage' },
    }),
  ],
};

export const resourceBindingResourcePermission: ResourcePermission = {
  actions: {
    create: integrationAdministering.create,
    bindToTarget: actorMayActOnTarget,
    manage: { all: [integrationAdministering.manage, actorMayManageTargetSpace] },
    delete: { all: [integrationAdministering.delete, actorMayManageTargetSpace] },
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
