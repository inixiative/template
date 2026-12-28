/**
 * @atlas
 * @kind schema
 * @partOf primitive:authz, feature:files
 * @uses none
 */
import { DateOperator, Operator } from '@inixiative/json-rules';
import {
  ArtifactKind,
  OperateAccess,
  type PlacementOperateAccess,
  type PlacementReadAccess,
  type Role,
} from '@template/db/generated/client/enums';
import type { StandardAction } from '@template/permissions/client';
import {
  actorMayPerformActionOnOwner,
  integrationAdministering,
  kindRules,
  ownerAccessOperateBranches,
  ownerAccessReadBranches,
  ownerModelIsOneOf,
  ownerPrivateReadBranches,
  ownerTenant,
  roleHeldVia,
  rowIsThereAnd,
} from '@template/permissions/rebac/rebacSchemaRules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';
import { roleHierarchy } from '@template/permissions/roles/shared';
import {
  fieldIs,
  kindIn,
  kindIs,
  operateAccessIs,
  readAccessIn,
  readAccessIs,
  roleIn,
} from '@template/shared/rules';

const rolesCovering: Record<StandardAction, readonly Role[]> = {
  own: roleHierarchy.slice(roleHierarchy.indexOf('owner')),
  manage: roleHierarchy.slice(roleHierarchy.indexOf('admin')),
  operate: roleHierarchy.slice(roleHierarchy.indexOf('member')),
  read: roleHierarchy,
};

const nonRootArtifactKinds = Object.values(ArtifactKind).filter((k) => k !== ArtifactKind.root);

const actingAsMemberToken: ActionRule = kindRules.ruleForEachKind('actor:Acting', 'model', {
  Token: kindRules.ruleKindIsOneOf('actor:Token', 'ownerModel', ['OrganizationUser', 'SpaceUser']),
});

const memberOwns = (
  rel: 'organizationUser' | 'spaceUser' | 'granteeOrganizationUser' | 'granteeSpaceUser',
  prefix = '',
): ActionRule => ({
  any: [
    { rel: `${prefix}${rel}.user`, action: 'own' },
    { all: [actingAsMemberToken, { rel: `${prefix}${rel}`, action: 'operate' }] },
  ],
});

const granteeWalk = (
  actions: { user: StandardAction; tenant: StandardAction; member?: 'own' | 'operate' },
  prefix = '',
): ActionRule => {
  const memberRule = (rel: 'granteeOrganizationUser' | 'granteeSpaceUser'): ActionRule =>
    actions.member === 'own'
      ? memberOwns(rel, prefix)
      : { rel: `${prefix}${rel}`, action: 'operate' };
  return kindRules.ruleForEachKind(
    'db:ArtifactPermission',
    'granteeModel',
    {
      User: { rel: `${prefix}granteeUser`, action: actions.user },
      Organization: { rel: `${prefix}granteeOrganization`, action: actions.tenant },
      Space: { rel: `${prefix}granteeSpace`, action: actions.tenant },
      OrganizationUser: memberRule('granteeOrganizationUser'),
      SpaceUser: memberRule('granteeSpaceUser'),
      CustomerRelationship: {
        rel: `${prefix}granteeCustomerRelationship`,
        action: actions.tenant,
      },
    },
    prefix,
  );
};

const grantNotExpired: ActionRule = {
  any: [
    rowIsThereAnd('artifactPermission.id', fieldIs('artifactPermission.expiresAt', null)),
    {
      rule: {
        all: [
          { field: 'artifactPermission.expiresAt', operator: Operator.exists },
          {
            field: 'artifactPermission.expiresAt',
            dateOperator: DateOperator.after,
            path: 'actor:Clock.now',
          },
        ],
      },
    },
  ],
};

const effectiveGrant = (action: StandardAction): ActionRule => ({
  rel: 'artifactEffectivePermissions',
  arrayOperator: 'any',
  condition: {
    all: [
      { rule: roleIn(rolesCovering[action], 'artifactPermission.') },
      grantNotExpired,
      granteeWalk(
        { user: action, tenant: action, member: action === 'own' ? 'own' : 'operate' },
        'artifactPermission.',
      ),
    ],
  },
});

export const artifactResourcePermission: ResourcePermission = {
  actions: {
    own: {
      any: [
        actorMayPerformActionOnOwner('own', '', ['User', 'Organization', 'Space']),
        { all: [ownerModelIsOneOf(['OrganizationUser']), memberOwns('organizationUser')] },
        { all: [ownerModelIsOneOf(['SpaceUser']), memberOwns('spaceUser')] },
        effectiveGrant('own'),
      ],
    },
    delete: {
      any: ['own', actorMayPerformActionOnOwner('own', '', ['OrganizationUser', 'SpaceUser'])],
    },
    manage: { any: ['own', integrationAdministering.manage, effectiveGrant('manage')] },
    operate: {
      any: [...ownerAccessOperateBranches('effectiveOperateAccess'), effectiveGrant('operate')],
    },
    read: {
      any: [...ownerAccessReadBranches('effectiveReadAccess'), effectiveGrant('read')],
    },
    create: integrationAdministering.create,
  },
};

const artifactPermissionRoleWrite: ActionRule = {
  all: [
    { rel: 'artifact', action: 'manage' },
    roleHeldVia((action) => ({ rel: 'artifact', action })),
  ],
};

const mayShareWithGrantee: ActionRule = kindRules.ruleForEachKind(
  'db:ArtifactPermission',
  'granteeModel',
  {
    User: true,
    Organization: true,
    Space: true,
    OrganizationUser: true,
    SpaceUser: true,
    CustomerRelationship: { rel: 'granteeCustomerRelationship', action: 'manage' },
  },
);

export const artifactPermissionResourcePermission: ResourcePermission = {
  actions: {
    manage: { all: [artifactPermissionRoleWrite, mayShareWithGrantee] },
    read: {
      any: [
        'manage',
        'leave',
        granteeWalk({ user: 'read', tenant: 'read' }),
        { rel: 'artifact', action: 'manage' },
      ],
    },
    create: 'manage',
    leave: granteeWalk({ user: 'operate', tenant: 'manage' }),
    delete: { any: ['leave', artifactPermissionRoleWrite] },
  },
};

const placementReadAccess = (...values: PlacementReadAccess[]): ActionRule => ({
  rule: values.length === 1 ? readAccessIs(values[0]!) : readAccessIn(values),
});

const placementOperateAccess = (value: PlacementOperateAccess): ActionRule => ({
  rule: operateAccessIs(value),
});

const containerIsRoot: ActionRule = { rule: kindIs(ArtifactKind.root, 'containerArtifact.') };

const containerIsNotRoot: ActionRule = {
  rule: kindIn(nonRootArtifactKinds, 'containerArtifact.'),
};

const placementSharedAccess = (allowInherit: boolean): ActionRule[] => [
  allowInherit ? placementReadAccess('inherit', 'public') : placementReadAccess('public'),
  { all: [placementReadAccess('tenant'), ownerTenant('read', 'containerArtifact.')] },
  { all: [placementOperateAccess('tenant'), ownerTenant('operate', 'containerArtifact.')] },
  ...(allowInherit
    ? [
        {
          all: [
            placementOperateAccess('inherit'),
            { rule: fieldIs('containerArtifact.effectiveOperateAccess', OperateAccess.tenant) },
            ownerTenant('operate', 'containerArtifact.'),
          ],
        },
      ]
    : []),
];

const placementAccessRead = (allowInherit: boolean): ActionRule => ({
  any: [...placementSharedAccess(allowInherit), ...ownerPrivateReadBranches('containerArtifact.')],
});

export const artifactPlacementResourcePermission: ResourcePermission = {
  actions: {
    create: {
      all: [
        { rel: 'artifact', action: 'read' },
        { rel: 'containerArtifact', action: 'operate' },
      ],
    },
    manage: {
      all: [
        { rel: 'artifact', action: 'read' },
        { rel: 'containerArtifact', action: 'manage' },
      ],
    },
    delete: {
      any: [
        { rel: 'containerArtifact', action: 'manage' },
        {
          all: [
            { rel: 'containerArtifact', action: 'operate' },
            {
              any: [
                { all: [containerIsRoot, { any: placementSharedAccess(false) }] },
                { all: [containerIsNotRoot, { any: placementSharedAccess(true) }] },
              ],
            },
          ],
        },
      ],
    },
    read: {
      any: [
        'manage',
        {
          all: [
            { rel: 'artifact', action: 'read' },
            {
              any: [
                { all: [containerIsRoot, placementAccessRead(false)] },
                {
                  all: [
                    containerIsNotRoot,
                    { rel: 'containerArtifact', action: 'read' },
                    placementAccessRead(true),
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  },
};
