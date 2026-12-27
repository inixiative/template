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

const actorMayReadSource: ActionRule = kindRules.ruleForEachKind(
  'db:ResourceBinding',
  'sourceModel',
  { Artifact: { rel: 'sourceArtifact', action: 'read' }, url: true },
);

const actorMayActOnTarget = (forDelete = false): ActionRule => {
  const memberRule = (rel: 'targetOrganizationUser' | 'targetSpaceUser'): ActionRule =>
    forDelete
      ? {
          any: [
            { rel, action: 'operate' },
            { rel, action: 'own' },
          ],
        }
      : { rel, action: 'operate' };
  return {
    any: [
      rowIsThereAnd('id', fieldIs('targetModel', null)),
      kindRules.ruleForEachKind('db:ResourceBinding', 'targetModel', {
        User: { rel: 'targetUser', action: 'operate' },
        OrganizationUser: memberRule('targetOrganizationUser'),
        SpaceUser: memberRule('targetSpaceUser'),
        Organization: { rel: 'targetOrganization', action: 'manage' },
        Space: { rel: 'targetSpace', action: 'manage' },
        CustomerRelationship: { rel: 'targetCustomerRelationship', action: 'manage' },
      }),
    ],
  };
};

export const resourceBindingResourcePermission: ResourcePermission = {
  actions: {
    create: {
      all: [integrationAdministering.create, actorMayReadSource, actorMayActOnTarget()],
    },
    manage: { all: [integrationAdministering.manage, actorMayActOnTarget()] },
    delete: { all: [integrationAdministering.delete, actorMayActOnTarget(true)] },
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
