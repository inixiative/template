/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz
 * @uses none
 */
import { ContactSource, IntegrationResourceStatus } from '@template/db/generated/client/enums';
import { partyIs } from '@template/db/registries/partyConditions';
import { schemaMapWithoutPermissions } from '@template/db/schemaMap';
import {
  artifactPermissionResourcePermission,
  artifactPlacementResourcePermission,
  artifactResourcePermission,
} from '@template/permissions/rebac/artifactResourcePermission';
import { inquiryResourcePermission } from '@template/permissions/rebac/inquiryResourcePermission';
import {
  actorIsAuthenticated,
  actorIsUser,
  actorIsUserOrDelegateOfUser,
  actorMayCreateTokenAtOwnerWithRole,
  actorOperatesOwnerUserOrManagesOwnerTenant,
  chainedStandardActions,
  integrationAccess,
  integrationAdministering,
  memberOwnedActions,
  memberOwnedRead,
  memberRowActions,
  ownerAccessOperateBranches,
  ownerAccessReadBranches,
  ownerActions,
  ownerModelIsOneOf,
  ownerPrivateReadBranches,
  ownerTenant,
  partyActions,
  rowIsThereAnd,
  tokenAdministering,
} from '@template/permissions/rebac/rebacSchemaRules';
import { resourceBindingResourcePermission } from '@template/permissions/rebac/resourceBindingResourcePermission';
import { settingResourcePermission } from '@template/permissions/rebac/settingResourcePermission';
import type { ActionRule, ResourcePermission, SchemaMap } from '@template/permissions/rebac/types';
import { fieldIs, fieldIsOneOf, readAccessIn, statusIn } from '@template/shared/rules';
import { omit } from 'es-toolkit';

// Default rows are readable by every authenticated actor (tenants see and override them);
// writes on default and all actions on admin match no owner arm, so only a superadmin reaches them.
const emailResourceActions: ResourcePermission['actions'] = {
  ...memberOwnedActions,
  read: {
    any: [
      'operate',
      memberOwnedRead,
      {
        all: [actorIsAuthenticated, { rule: partyIs('owner', 'default') }],
      },
    ],
  },
  create: integrationAdministering.create,
};

const communicationLogRead: ActionRule = {
  any: [
    { all: [{ rule: partyIs('sender', 'User') }, { rel: 'senderUser', action: 'operate' }] },
    {
      all: [
        { rule: partyIs('sender', 'Organization') },
        { rel: 'senderOrganization', action: 'operate' },
      ],
    },
    { all: [{ rule: partyIs('sender', 'Space') }, { rel: 'senderSpace', action: 'operate' }] },
    {
      all: [
        { rule: partyIs('sender', 'OrganizationUser') },
        {
          any: [
            { rel: 'senderOrganizationUser', action: 'operate' },
            { rel: 'senderOrganizationUser', action: 'own' },
          ],
        },
      ],
    },
    {
      all: [
        { rule: partyIs('sender', 'SpaceUser') },
        {
          any: [
            { rel: 'senderSpaceUser', action: 'operate' },
            { rel: 'senderSpaceUser', action: 'own' },
          ],
        },
      ],
    },
  ],
};

const actorsIntegrationOnSharedProject: ActionRule = {
  all: [
    ownerModelIsOneOf(['Organization', 'Space'], 'project.'),
    ownerModelIsOneOf(['OrganizationUser', 'SpaceUser'], 'integration.'),
    { rel: 'integration', action: 'manage' },
    { rel: 'project', action: 'operate' },
  ],
};

const notAPersonsIntegrationOnSharedProject: ActionRule = {
  any: [
    ownerModelIsOneOf(['User', 'OrganizationUser', 'SpaceUser'], 'project.'),
    ownerModelIsOneOf(['Organization', 'Space'], 'integration.'),
  ],
};

export const schemaMap: SchemaMap = {
  ...schemaMapWithoutPermissions,
  permissions: {
    'db:User': {
      actions: {
        own: null,
        manage: 'own',
        operate: 'manage',
        read: 'operate',
        delegateFull: { all: [actorIsUser, 'own'] },
        'user.rotateJwts': { all: [actorIsUser, 'operate'] },
        'user.changePassword': { all: [actorIsUser, 'operate'] },
        'user.manageTwoFactor': { all: [actorIsUser, 'own'] },
        'user.redact': { all: [actorIsUser, 'own'] },
      },
    },

    'db:Organization': {
      actions: {
        own: null,
        manage: 'own',
        operate: 'manage',
        read: 'operate',
        create: actorIsUserOrDelegateOfUser,
        delete: { all: [actorIsUser, 'own'] },
      },
    },

    'db:Space': {
      actions: {
        own: { rel: 'organization', action: 'own' },
        manage: 'own',
        operate: 'manage',
        read: 'operate',
      },
    },

    // Owner-polymorphic models: per-row permissionRules are merged additively
    // over the standard owner-walk by check() — see packages/permissions/src/rebac/rebacSchemaRules.ts.
    // Contact: the email made at user creation to mirror the login (source userCreation) is
    // locked against manage (update/delete both gate on manage) — it stays in sync
    // with auth, never edited directly. Every other contact takes the owner walk.
    'db:Contact': {
      actions: {
        ...ownerActions(),
        manage: {
          all: [
            {
              any: [
                rowIsThereAnd('id', fieldIs('source', null)),
                {
                  rule: fieldIsOneOf(
                    'source',
                    Object.values(omit(ContactSource, [ContactSource.userCreation])),
                  ),
                },
              ],
            },
            ownerActions().manage,
          ],
        },
        create: {
          any: [
            { rel: 'user', action: 'operate' },
            { rel: 'organization', action: 'manage' },
            { rel: 'space', action: 'manage' },
          ],
        },
      },
    },
    'db:WebhookSubscription': { actions: { ...ownerActions(), create: 'operate' } },
    'db:Segment': {
      actions: { ...ownerActions(), create: actorOperatesOwnerUserOrManagesOwnerTenant },
    },
    'db:EmailTemplate': { actions: emailResourceActions },
    'db:EmailComponent': { actions: emailResourceActions },
    'db:CommunicationLog': { actions: { read: communicationLogRead } },
    'db:SegmentMember': {
      actions: chainedStandardActions({
        own: { rel: 'segment', action: 'own' },
        manage: { rel: 'segment', action: 'manage' },
        operate: { rel: 'segment', action: 'operate' },
        read: { rel: 'segment', action: 'read' },
      }),
    },
    'db:Integration': { actions: { ...integrationAdministering, ...integrationAccess } },
    'db:IntegrationFamily': {
      actions: { ...omit(integrationAdministering, ['delegateFull']), ...integrationAccess },
    },
    'db:IntegrationResource': {
      actions: {
        manage: { rel: 'integration', action: 'manage' },
        operate: { any: ['manage', { rel: 'integration', action: 'operate' }] },
        read: { any: ['operate', { rel: 'integration', action: 'read' }] },
        create: 'manage',
        delete: { any: ['manage', { rel: 'integration', action: 'delete' }] },
      },
    },
    'db:Project': {
      actions: {
        ...omit(integrationAdministering, ['delegateFull']),
        operate: { any: ownerAccessOperateBranches() },
        read: { any: ownerAccessReadBranches() },
        // why: linked integrations name people, and anyone at all reads a public project.
        readIntegrations: {
          all: [
            'read',
            {
              any: [
                { rule: readAccessIn(['private', 'tenant']) },
                'operate',
                ...ownerPrivateReadBranches(),
                ownerTenant('read'),
              ],
            },
          ],
        },
      },
    },
    'db:ProjectIntegration': {
      actions: {
        create: { all: ['manage', { rel: 'integration', action: 'operate' }] },
        manage: {
          any: [
            actorsIntegrationOnSharedProject,
            { all: [notAPersonsIntegrationOnSharedProject, { rel: 'project', action: 'manage' }] },
          ],
        },
        operate: {
          any: [
            'manage',
            { all: [notAPersonsIntegrationOnSharedProject, { rel: 'project', action: 'operate' }] },
          ],
        },
        read: { any: ['operate', { rel: 'project', action: 'read' }] },
        delete: {
          any: [
            { rel: 'project', action: 'manage' },
            { rel: 'integration', action: 'manage' },
          ],
        },
      },
    },
    'db:ProjectIntegrationResource': {
      actions: {
        create: {
          all: [
            {
              any: [
                { rel: 'project', action: 'manage' },
                { rel: 'projectIntegration', action: 'manage' },
              ],
            },
            { rel: 'integrationResource', action: 'operate' },
            {
              rule: statusIn(
                [IntegrationResourceStatus.tracked, IntegrationResourceStatus.missing],
                'integrationResource.',
              ),
            },
          ],
        },
        delete: {
          any: [
            { rel: 'project', action: 'manage' },
            { rel: 'integrationResource', action: 'manage' },
          ],
        },
        read: { rel: 'project', action: 'read' },
      },
    },
    'db:Setting': settingResourcePermission,
    'db:Artifact': artifactResourcePermission,
    'db:ArtifactPermission': artifactPermissionResourcePermission,
    'db:ArtifactPlacement': artifactPlacementResourcePermission,
    'db:CustomerRelationship': {
      actions: partyActions('db:CustomerRelationship', ['customerModel', 'providerModel']),
    },
    'db:FileVersion': {
      actions: {
        operate: { rel: 'artifact', action: 'operate' },
        read: { any: ['operate', { rel: 'artifact', action: 'read' }] },
      },
    },
    'db:ResourceBinding': resourceBindingResourcePermission,
    'db:Flow': { actions: { ...ownerActions(['user']), create: 'operate' } },

    'db:OrganizationUser': { actions: memberRowActions('organization') },

    'db:SpaceUser': { actions: memberRowActions('space') },

    'db:Token': {
      actions: {
        leave: { rel: 'user', action: 'operate' },
        manage: tokenAdministering,
        read: { any: ['leave', 'manage'] },
        create: { all: [actorIsUser, actorMayCreateTokenAtOwnerWithRole] },
        delete: { any: ['leave', 'manage'] },
      },
    },

    'db:AuthProvider': {
      actions: {
        own: { rel: 'organization', action: 'own' },
        create: 'own',
      },
    },
    'db:Inquiry': inquiryResourcePermission,
  },
};
