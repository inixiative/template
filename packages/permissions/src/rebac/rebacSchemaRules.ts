/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import { type Condition, Operator } from '@inixiative/json-rules';
import { makeKindRules, ruleFieldEqualsPath } from '@inixiative/permissions';
import { ActorModel, schemaMapWithoutPermissions } from '@template/db/schemaMap';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';
import { roleHierarchy, roleToStandardAction } from '@template/permissions/roles/shared';

export const privilegedRoles = ['owner', 'admin'];
export const unprivilegedRoles = roleHierarchy.filter((role) => !privilegedRoles.includes(role));
export const kindRules = makeKindRules(schemaMapWithoutPermissions);
const kind = kindRules;

export const isNull = (field: string): Condition => ({
  field,
  operator: Operator.equals,
  value: null,
});

export const rowIsThereAnd = (rowKey: string, ...conditions: Condition[]): ActionRule => ({
  rule: { all: [{ field: rowKey, operator: Operator.exists }, ...conditions] },
});

export const actorIsAuthenticated: ActionRule = kind.ruleKindIsOneOf(
  'actor:Acting',
  'model',
  Object.values(ActorModel),
);

export const actorIsUser: ActionRule = kind.ruleKindIsOneOf('actor:Acting', 'model', ['User']);

export const actorIsDelegateOfUser: ActionRule = kind.ruleForEachKind('actor:Acting', 'model', {
  Token: kind.ruleKindIsOneOf('actor:Token', 'ownerModel', ['User']),
});

export const actorIsUserOrDelegateOfUser: ActionRule = {
  any: [actorIsUser, actorIsDelegateOfUser],
};

export const ownerRelations = [
  ['User', 'user'],
  ['Organization', 'organization'],
  ['OrganizationUser', 'organizationUser'],
  ['Space', 'space'],
  ['SpaceUser', 'spaceUser'],
  ['Integration', 'integration'],
] as const;

type OwnerModel = (typeof ownerRelations)[number][0];

const everyOwner = ownerRelations.map(([ownerModel]) => ownerModel);
const organizationOrSpace: OwnerModel[] = ['Organization', 'Space'];
const members: OwnerModel[] = ['OrganizationUser', 'SpaceUser'];
const notIntegration = everyOwner.filter((ownerModel) => ownerModel !== 'Integration');

export const actingAsAPerson: ActionRule = kind.ruleForEachKind('actor:Acting', 'model', {
  User: true,
  Token: kind.ruleKindIsOneOf('actor:Token', 'ownerModel', notIntegration),
});

export const actingAsTheRecordsIntegration: ActionRule = kind.ruleForEachKind(
  'actor:Acting',
  'model',
  {
    Token: {
      all: [
        kind.ruleKindIsOneOf('actor:Token', 'ownerModel', ['Integration']),
        ruleFieldEqualsPath('integrationId', 'actor:Token.integrationId'),
      ],
    },
  },
);

export const ownerModelIsOneOf = (owners: OwnerModel[], at = ''): ActionRule => ({
  rule: { field: `${at}ownerModel`, operator: Operator.in, value: owners },
});

export const actorMayPerformActionOnOwner = (
  action: string,
  at = '',
  owners: OwnerModel[] = everyOwner,
): ActionRule => ({
  any: ownerRelations
    .filter(([ownerModel]) => owners.includes(ownerModel))
    .map(([ownerModel, rel]) => ({
      all: [ownerModelIsOneOf([ownerModel], at), { rel: `${at}${rel}`, action }],
    })),
});

export const actorManagesRecordUser = (at = ''): ActionRule => ({
  rel: `${at}user`,
  action: 'manage',
});

export const roleHeldVia = (heldAt: (action: string) => ActionRule): ActionRule => ({
  any: [
    { all: [rowIsThereAnd('id', isNull('role')), heldAt('read')] },
    ...roleHierarchy.map((role) => ({
      all: [
        { rule: { field: 'role', operator: Operator.equals, value: role } },
        heldAt(roleToStandardAction(role)),
      ],
    })),
  ],
});

export const roleHeldAtOwner = (at = '', owners: OwnerModel[] = everyOwner): ActionRule =>
  roleHeldVia((action) => actorMayPerformActionOnOwner(action, at, owners));

export const memberRoleWrite = (tenant: 'organization' | 'space'): ActionRule => ({
  all: [{ rel: tenant, action: 'manage' }, roleHeldVia((action) => ({ rel: tenant, action }))],
});

export const memberRowActions = (tenant: 'organization' | 'space') => ({
  own: { rel: tenant, action: 'own' },
  manage: { any: ['own', { rel: tenant, action: 'manage' }] },
  operate: { rel: 'user', action: 'manage' },
  read: {
    any: ['operate', 'manage', { rel: 'user', action: 'read' }, { rel: tenant, action: 'read' }],
  },
  leave: { rel: 'user', action: 'manage' },
  changeEntitlements: memberRoleWrite(tenant),
  delete: { any: ['leave', memberRoleWrite(tenant)] },
  delegateFull: { all: [actorIsUser, 'operate'] },
});

export const ownedByYouOrOrganizationOrSpaceYouManage = (at = ''): ActionRule => ({
  any: [
    actorMayPerformActionOnOwner('manage', at, organizationOrSpace),
    actorManagesRecordUser(at),
  ],
});

export const actorOperatesOwnerUserOrManagesOwnerTenant: ActionRule = {
  any: [
    actorMayPerformActionOnOwner('operate', '', ['User']),
    actorMayPerformActionOnOwner('manage', '', organizationOrSpace),
  ],
};

const notMembers: OwnerModel[] = ['User', 'Organization', 'Space'];

const operatesAtItsMembersTenant: ActionRule = {
  any: [
    { all: [ownerModelIsOneOf(['OrganizationUser']), { rel: 'organization', action: 'operate' }] },
    { all: [ownerModelIsOneOf(['SpaceUser']), { rel: 'space', action: 'operate' }] },
  ],
};

export const integrationAdministering = {
  create: {
    any: [
      actorOperatesOwnerUserOrManagesOwnerTenant,
      {
        all: [
          ownerModelIsOneOf(members),
          actorMayPerformActionOnOwner('operate', '', members),
          operatesAtItsMembersTenant,
        ],
      },
    ],
  },
  manage: {
    any: [
      actorMayPerformActionOnOwner('manage', '', ['User']),
      actorMayPerformActionOnOwner('manage', '', organizationOrSpace),
      actorMayPerformActionOnOwner('operate', '', members),
    ],
  },
  delete: { any: ['manage', actorMayPerformActionOnOwner('own', '', members)] },
  delegateFull: {
    all: [
      actorIsUser,
      {
        any: [
          actorMayPerformActionOnOwner('manage', '', ['User']),
          actorMayPerformActionOnOwner('own', '', organizationOrSpace),
          actorMayPerformActionOnOwner('operate', '', members),
        ],
      },
    ],
  },
} satisfies Record<string, ActionRule>;

export const integrationAccess = {
  operate: { any: ['manage', actorMayPerformActionOnOwner('operate', '', notMembers)] },
  read: {
    any: [
      'operate',
      actorMayPerformActionOnOwner('read', '', notMembers),
      actorMayPerformActionOnOwner('own', '', members),
    ],
  },
} satisfies Record<string, ActionRule>;

export const ownerTenant = (action: 'read' | 'operate', at = ''): ActionRule => ({
  any: [
    {
      all: [
        ownerModelIsOneOf(['Organization', 'OrganizationUser'], at),
        { rel: `${at}organization`, action },
      ],
    },
    { all: [ownerModelIsOneOf(['Space', 'SpaceUser'], at), { rel: `${at}space`, action }] },
  ],
});

export const ownerPrivateReadBranches = (at = ''): ActionRule[] => [
  actorMayPerformActionOnOwner('read', at, ['User']),
  actorMayPerformActionOnOwner('own', at, ['OrganizationUser', 'SpaceUser']),
];

export const ownerAccessOperateBranches = (operateField = 'operateAccess'): ActionRule[] => [
  'manage',
  actorMayPerformActionOnOwner('operate', '', ['User']),
  {
    all: [
      { rule: { field: operateField, operator: Operator.equals, value: 'tenant' } },
      ownerTenant('operate'),
    ],
  },
];

export const ownerAccessReadBranches = (readField = 'readAccess'): ActionRule[] => [
  'operate',
  ...ownerPrivateReadBranches(),
  { rule: { field: readField, operator: Operator.equals, value: 'public' } },
  {
    all: [
      { rule: { field: readField, operator: Operator.equals, value: 'tenant' } },
      ownerTenant('read'),
    ],
  },
];

// Read on an integration row, whose owner is never another integration.
export const integrationRoleWrite: ActionRule = {
  any: [
    actorMayPerformActionOnOwner('delegateFull', '', notIntegration),
    { all: ['manage', roleHeldAtOwner('', notIntegration)] },
  ],
};

export const actorMayCreateTokenAtOwnerWithRole: ActionRule = {
  any: [
    {
      all: [
        ownerModelIsOneOf(notIntegration),
        ownedByYouOrOrganizationOrSpaceYouManage(),
        { any: [ownerModelIsOneOf(['User', ...members]), roleHeldAtOwner('', notIntegration)] },
      ],
    },
    {
      all: [
        ownerModelIsOneOf(['Integration']),
        ownedByYouOrOrganizationOrSpaceYouManage('integration.'),
        {
          any: [
            ownerModelIsOneOf(['User', ...members], 'integration.'),
            // An integration's owner is never another integration: no `integration.integration`.
            roleHeldAtOwner('integration.', notIntegration),
          ],
        },
      ],
    },
  ],
};

export const tokenAdministering: ActionRule = {
  any: [
    actorMayPerformActionOnOwner('manage', '', ['User']),
    actorMayPerformActionOnOwner('manage', '', organizationOrSpace),
    actorMayPerformActionOnOwner('operate', '', members),
    actorMayPerformActionOnOwner('own', '', members),
    { all: [ownerModelIsOneOf(['Integration']), { rel: 'integration', action: 'delete' }] },
  ],
};

type StandardRules = { own: ActionRule; manage: ActionRule; operate: ActionRule; read: ActionRule };

export const chainedStandardActions = ({ own, manage, operate, read }: StandardRules) => ({
  own,
  manage: { any: ['own', manage] },
  operate: { any: ['manage', operate] },
  read: { any: ['operate', read] },
});

export const memberOwnedRead: ActionRule = actorMayPerformActionOnOwner('read', '', notMembers);

// The owner walk for rows a member may own: each arm checks the row's own ownerModel, so a member's
// row is reached by the member and the tenant's owner, never by the tenant's admins.
export const memberOwnedActions: ResourcePermission['actions'] = chainedStandardActions({
  own: actorMayPerformActionOnOwner('own', '', notIntegration),
  manage: integrationAdministering.manage,
  operate: actorMayPerformActionOnOwner('operate', '', notMembers),
  read: memberOwnedRead,
});

const standardActionsFrom = (ruleFor: (action: string) => ActionRule) =>
  chainedStandardActions({
    own: ruleFor('own'),
    manage: ruleFor('manage'),
    operate: ruleFor('operate'),
    read: ruleFor('read'),
  });

export const ownerActions = (
  rels: readonly string[] = ['user', 'organization', 'space'],
): ResourcePermission['actions'] =>
  standardActionsFrom((action) => ({ any: rels.map((rel) => ({ rel, action })) }));

/** Whoever may do it to any one party may do it to the record. `axes` names the sides that are equal parties: not every axis is one. */
export const partyActions = (
  resource: string,
  axes: readonly string[],
): ResourcePermission['actions'] =>
  standardActionsFrom((action) => ({
    any: axes.map((axis) => kind.ruleActionThroughEachKind(resource, axis, action)),
  }));
