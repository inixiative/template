import { describe, expect, it } from 'bun:test';
import { fieldOf, relationTarget } from '@inixiative/field-map';
import type { Condition } from '@inixiative/json-rules';
import { type HydratedRecord, resourceOfModel, toAccessor } from '@template/db';
import { InquiryType, Role } from '@template/db/generated/client/enums';
import { prismaMap } from '@template/db/generated/prismaMap';
import { nestIncludedRelations } from '@template/db/utils/nestIncludedRelations';
import {
  ActorModel,
  applyPermissions,
  createPermissions,
  type Permix,
} from '@template/permissions/client';
import { check } from '@template/permissions/rebac/check';
import {
  inquiryPartyRule,
  inquiryResourcePermissionFromParties,
} from '@template/permissions/rebac/inquiryResourcePermission';
import { INQUIRY_TYPES } from '@template/permissions/rebac/inquiryTypes';
import { rowIsThereAnd } from '@template/permissions/rebac/rebacSchemaRules';
import { schemaMap } from '@template/permissions/rebac/schema';
import type { ActionRule } from '@template/permissions/rebac/types';
import { permissionsOfUser } from '@template/permissions/roles/permissionsOfUser';
import { fieldIs } from '@template/shared/rules';

type Gated = { any: { all: [{ rule: { operator: string; value: string } }, unknown] }[] };
const modelAt = (path: string): string | undefined =>
  relationTarget(prismaMap, 'Inquiry', path) ?? undefined;

const actionsOf = (model: string) =>
  Object.keys(schemaMap.permissions[resourceOfModel(model)]?.actions ?? {});

const leaves = (condition: Condition): Condition[] => {
  if (typeof condition !== 'object') return [];
  if ('all' in condition) return condition.all.flatMap(leaves);
  if ('any' in condition) return condition.any.flatMap(leaves);
  return [condition];
};

const leafNames = (rule: ActionRule): string[] => {
  if (rule === null || typeof rule === 'boolean') return [];
  if (typeof rule === 'string') return [`:${rule}`];
  if ('any' in rule) return rule.any.flatMap(leafNames);
  if ('all' in rule) return rule.all.flatMap(leafNames);
  if ('arrayOperator' in rule) return [`${rule.rel}[]`];
  if ('rel' in rule) return [`${rule.rel}:${rule.action}`];
  return leaves(rule.rule as Condition).map((leaf) => (leaf as { field: string }).field);
};

const isKnown = (name: string) => {
  // why: `actor:` rows are who the check runs for, not columns of the inquiry
  if (name.startsWith('actor:')) return true;
  if (!name.includes(':')) return fieldOf(prismaMap, 'Inquiry', name.split('.')[0]) !== undefined;
  const [rel, action] = name.split(':');
  const model = rel ? modelAt(rel) : 'Inquiry';
  return !!model && actionsOf(model).includes(action as string);
};

const unknownNames = (rule: ActionRule) => leafNames(rule).filter((name) => !isKnown(name));

describe('inquiryResourcePermissionFromParties', () => {
  it('declares parties for every inquiry type', () => {
    expect(Object.keys(INQUIRY_TYPES).sort()).toEqual(Object.values(InquiryType).sort());
  });

  it('names only relations, actions and fields the schema actually has, in every send, resolve and read rule', () => {
    const declared = Object.values(inquiryResourcePermissionFromParties(INQUIRY_TYPES).actions);

    expect(declared.flatMap(unknownNames)).toEqual([]);
    expect(declared.flatMap(leafNames)).toContain('sourceSpace.organization:own');
    expect(declared.flatMap(leafNames)).toContain('content.role');
  });

  it('reports a misspelt relation, action or field inside a rule-form level', () => {
    expect(
      unknownNames({
        any: [
          {
            all: [
              { rule: { field: 'content.role', operator: 'in', value: [] } },
              { rel: 'sourceOrganization', action: 'onw' },
            ],
          },
          { rel: 'sourceSpace.organisation', action: 'own' },
          { rule: { field: 'contnet.role', operator: 'equals', value: null } },
        ],
      }),
    ).toEqual(['sourceOrganization:onw', 'sourceSpace.organisation:own', 'contnet.role']);
  });

  it('gates each grant on the party model and asks the relation named for its side and model', () => {
    expect(inquiryPartyRule('source', { model: 'Organization', send: 'own' }, 'send')).toEqual({
      all: [
        { rule: { field: 'sourceModel', operator: 'equals', value: 'Organization' } },
        { rel: 'sourceOrganization', action: 'own' },
      ],
    });
  });

  it('uses a level written as a rule exactly as written', () => {
    expect(
      inquiryPartyRule(
        'source',
        { model: 'Space', send: { rel: 'sourceSpace.organization', action: 'own' } },
        'send',
      ),
    ).toEqual({
      all: [
        { rule: { field: 'sourceModel', operator: 'equals', value: 'Space' } },
        { rel: 'sourceSpace.organization', action: 'own' },
      ],
    });
  });

  it('grants nothing for the platform (superadmin) or for a verb the party does not declare', () => {
    expect(inquiryPartyRule('target', { model: 'admin' }, 'resolve')).toBeNull();
    expect(inquiryPartyRule('target', { model: 'User', resolve: 'manage' }, 'send')).toBeNull();
  });

  it('gates each send, resolve and read branch on its own type', () => {
    const { actions } = inquiryResourcePermissionFromParties(INQUIRY_TYPES);
    const gates = (rule: unknown) =>
      (rule as Gated).any.map(({ all: [gate] }) => [gate.rule.operator, gate.rule.value]);
    const expected = Object.keys(INQUIRY_TYPES).map((type) => ['equals', type]);

    expect(gates(actions.send)).toEqual(expected);
    expect(gates(actions.resolve)).toEqual(expected);
  });

  it('reads party-wide, whatever the type, each party on its own channel: a person the sides that name them, an organization the sides on it alone, a space the sides with no person', () => {
    const channel = (side: string, model: string, clear: string[]) => ({
      all: [
        {
          any: [
            { rule: fieldIs(`${side}Model`, model) },
            rowIsThereAnd('id', ...clear.map((key) => fieldIs(`${side}${key}`, null))),
          ],
        },
        { rel: `${side}${model}`, action: 'manage' },
      ],
    });
    expect(inquiryResourcePermissionFromParties(INQUIRY_TYPES).actions.read).toEqual({
      any: (['source', 'target'] as const).flatMap((side) => [
        { rel: `${side}User`, action: 'read' },
        channel(side, 'Organization', ['SpaceId', 'UserId']),
        channel(side, 'Space', ['UserId']),
      ]),
    });
  });

  it('is what the rebac schema serves for db:Inquiry', () => {
    expect(schemaMap.permissions['db:Inquiry']).toEqual(
      inquiryResourcePermissionFromParties(INQUIRY_TYPES),
    );
  });
});

describe('inquiryResourcePermissionFromParties through the real check, per inquiry type', () => {
  const organization = { id: 'o1' };
  const otherOrganization = { id: 'o2' };
  const space = { id: 's1', organizationId: organization.id, organization };

  type Seat = { organization?: Role; otherOrganization?: Role; space?: Role };

  const principal = async (seat: Seat, userId = 'u1') => {
    const permix = createPermissions();
    await applyPermissions(
      permix,
      permissionsOfUser(
        userId,
        [
          ...(seat.organization
            ? [{ organizationId: organization.id, role: seat.organization }]
            : []),
          ...(seat.otherOrganization
            ? [{ organizationId: otherOrganization.id, role: seat.otherOrganization }]
            : []),
        ],
        seat.space ? [{ spaceId: space.id, role: seat.space }] : [],
      ),
    );
    permix.setActor({ model: ActorModel.User, record: { id: userId } });
    return permix;
  };

  const superadmin = async () => {
    const permix = createPermissions();
    permix.setSuperadmin(true);
    return permix;
  };

  const can = (permix: Permix, record: object, action: 'send' | 'resolve') =>
    check(permix, 'inquiry', record as HydratedRecord, action);

  const invite = (role: Role) => ({
    type: 'inviteOrganizationUser',
    sourceModel: 'Organization',
    sourceOrganizationId: organization.id,
    sourceOrganization: organization,
    targetModel: 'User',
    targetUserId: 'u9',
    targetUser: { id: 'u9' },
    content: { role },
  });

  const createSpace = {
    type: 'createSpace',
    sourceModel: 'Organization',
    sourceOrganizationId: organization.id,
    sourceOrganization: organization,
    targetModel: 'admin',
  };

  const updateSpace = {
    type: 'updateSpace',
    sourceModel: 'Space',
    sourceSpaceId: space.id,
    sourceSpace: space,
    targetModel: 'admin',
  };

  const transferSpace = {
    type: 'transferSpace',
    sourceModel: 'Space',
    sourceSpaceId: space.id,
    sourceSpace: space,
    targetModel: 'Organization',
    targetOrganizationId: otherOrganization.id,
    targetOrganization: otherOrganization,
  };

  const roles = Object.values(Role);

  it('inviteOrganizationUser: an owner sends every role, an admin the low roles, a member nothing', async () => {
    const sendable = async (seat: Seat) => {
      const permix = await principal(seat);
      return roles.filter((role) => can(permix, invite(role), 'send'));
    };

    expect(await sendable({ organization: 'owner' })).toEqual(roles);
    expect(await sendable({ organization: 'admin' })).toEqual(['member', 'viewer']);
    expect(await sendable({ organization: 'member' })).toEqual([]);
    expect(await sendable({ otherOrganization: 'owner' })).toEqual([]);
  });

  it('inviteOrganizationUser: the invited user resolves, no one else in the organization does', async () => {
    expect(can(await principal({}, 'u9'), invite('member'), 'resolve')).toBe(true);
    expect(can(await principal({ organization: 'owner' }), invite('member'), 'resolve')).toBe(
      false,
    );
  });

  it("createSpace: the organization's owner sends, its admin does not", async () => {
    expect(can(await principal({ organization: 'owner' }), createSpace, 'send')).toBe(true);
    expect(can(await principal({ organization: 'admin' }), createSpace, 'send')).toBe(false);
    expect(can(await principal({ otherOrganization: 'owner' }), createSpace, 'send')).toBe(false);
  });

  it("updateSpace: the space's owner or its organization's owner sends, a space admin does not", async () => {
    expect(can(await principal({ space: 'owner' }), updateSpace, 'send')).toBe(true);
    expect(can(await principal({ organization: 'owner' }), updateSpace, 'send')).toBe(true);
    expect(can(await principal({ space: 'admin' }), updateSpace, 'send')).toBe(false);
    expect(can(await principal({ otherOrganization: 'owner' }), updateSpace, 'send')).toBe(false);
  });

  it("transferSpace: the owner of the space's organization sends, the target organization's owner resolves", async () => {
    expect(can(await principal({ organization: 'owner' }), transferSpace, 'send')).toBe(true);
    expect(can(await principal({ space: 'owner' }), transferSpace, 'send')).toBe(false);
    expect(can(await principal({ organization: 'admin' }), transferSpace, 'send')).toBe(false);
    expect(can(await principal({ otherOrganization: 'owner' }), transferSpace, 'send')).toBe(false);

    expect(can(await principal({ otherOrganization: 'owner' }), transferSpace, 'resolve')).toBe(
      true,
    );
    expect(can(await principal({ otherOrganization: 'admin' }), transferSpace, 'resolve')).toBe(
      false,
    );
    expect(can(await principal({ organization: 'owner' }), transferSpace, 'resolve')).toBe(false);
  });

  it('uses the same owner action on the list row as on the nested target', async () => {
    const user = { id: 'u2' };
    const flatSpace = { id: space.id, organizationId: organization.id };
    const people = [
      await principal({ organization: 'admin' }),
      await principal({ organization: 'owner' }),
      await principal({ space: 'admin' }),
      await principal({}, user.id),
      await principal({ otherOrganization: 'owner' }),
    ];
    const operator = createPermissions();
    await operator.setup([{ resource: 'db:User', id: user.id, actions: { operate: true } }]);
    operator.setActor({ model: ActorModel.User, record: { id: 'operator' } });
    people.push(operator);

    const organizationColumns = { organizationId: organization.id };
    const spaceColumns = { ...organizationColumns, spaceId: space.id };
    const userColumns = { userId: user.id };
    for (const [ownerModel, columns, links] of [
      ['User', userColumns, { user }],
      ['Organization', organizationColumns, { organization }],
      ['Space', spaceColumns, { organization, space }],
      [
        'OrganizationUser',
        { ...organizationColumns, ...userColumns },
        { user, organization, organizationUser: { user, organization } },
      ],
      [
        'SpaceUser',
        { ...spaceColumns, ...userColumns },
        { user, organization, space, spaceUser: { user, space } },
      ],
    ] as const) {
      const integration = { id: 'g', ownerModel, ...columns };
      const token = { id: 't', ownerModel, ...columns };
      const integrationOwned = {
        ...token,
        ownerModel: 'Integration',
        integrationId: integration.id,
      };
      for (const [targetModel, target, nested] of [
        ['Token', token, { ...token, ...links }],
        [
          'Token',
          integrationOwned,
          { ...integrationOwned, ...links, integration: { ...integration, ...links } },
        ],
        ['Integration', integration, { ...integration, ...links }],
      ] as const) {
        const row = nestIncludedRelations('Inquiry', {
          type: 'changeEntitlements',
          targetModel,
          [`target${targetModel}Id`]: target.id,
          targetUserId: 'userId' in columns ? user.id : null,
          targetOrganizationId: 'organizationId' in columns ? organization.id : null,
          targetSpaceId: 'spaceId' in columns ? flatSpace.id : null,
          targetOrganizationUser:
            ownerModel === 'OrganizationUser' ? { id: 'ou', ...columns } : null,
          targetSpaceUser: ownerModel === 'SpaceUser' ? { id: 'su', ...columns } : null,
          ...('integrationId' in target ? { targetIntegrationId: integration.id } : {}),
          targetUser: 'userId' in columns ? user : null,
          targetOrganization: 'organizationId' in columns ? organization : null,
          targetSpace: 'spaceId' in columns ? flatSpace : null,
          targetIntegration: 'integrationId' in target ? integration : null,
          [`target${targetModel}`]: target,
        });
        const action = targetModel === 'Token' ? 'delete' : 'manage';
        for (const actor of people) {
          expect(can(actor, row, 'resolve')).toBe(
            check(actor, toAccessor(targetModel), nested, action),
          );
        }
      }
    }
  });

  it('links the organization that holds the space without turning organization read into space read', async () => {
    const viewer = await principal({ organization: 'viewer' });
    const rule = { 'db:Space': { read: { rel: 'organization', action: 'read' } } };
    const listRow = {
      type: 'changeEntitlements',
      sourceModel: 'User',
      sourceUserId: 'u1',
      sourceUser: { id: 'u1' },
      targetModel: 'Integration',
      targetIntegrationId: 'g',
      targetOrganizationId: organization.id,
      targetSpaceId: space.id,
      targetSpace: { id: space.id, organizationId: organization.id },
      targetIntegration: {
        id: 'g',
        ownerModel: 'Space',
        organizationId: organization.id,
        spaceId: space.id,
      },
    };
    const withRule = {
      ...listRow,
      targetOrganization: { ...organization, tenantPermissionRules: rule },
    };
    const linked = nestIncludedRelations('Inquiry', withRule);
    expect(can(viewer, linked, 'send')).toBe(true);
    expect(can(viewer, linked, 'resolve')).toBe(false);
    expect(withRule.targetSpace).not.toHaveProperty('organization');
    expect(withRule.targetIntegration).not.toHaveProperty('space');
    for (const targetOrganization of [
      organization,
      null,
      { ...otherOrganization, tenantPermissionRules: rule },
    ]) {
      const withoutGrant = nestIncludedRelations('Inquiry', {
        ...listRow,
        targetOrganization,
      });
      expect(can(viewer, withoutGrant, 'send')).toBe(false);
    }
  });

  it('requires the real matching membership to exercise tenant ownership of a member token', async () => {
    const owner = await principal({ organization: 'owner' });
    const row = {
      type: 'changeEntitlements',
      targetModel: 'Token',
      targetTokenId: 't',
      targetOrganizationId: organization.id,
      targetOrganization: organization,
      targetUserId: 'u2',
      targetUser: { id: 'u2' },
      targetToken: {
        id: 't',
        ownerModel: 'OrganizationUser',
        organizationId: organization.id,
        userId: 'u2',
      },
    };
    for (const targetOrganizationUser of [
      null,
      { id: 'wrong', userId: 'u3', organizationId: organization.id },
    ]) {
      const linked = nestIncludedRelations('Inquiry', { ...row, targetOrganizationUser });
      expect(can(owner, linked, 'resolve')).toBe(false);
    }
  });

  it("an organization reads what its token received after the token is deleted, and never a member's", async () => {
    const reads = async (seat: Seat, record: object) =>
      check(await principal(seat), 'inquiry', record as HydratedRecord, 'read');
    const toToken = {
      id: 'i1',
      type: 'inviteOrganizationUser',
      sourceModel: 'User',
      sourceUserId: 'u9',
      targetModel: 'Token',
      targetTokenId: 't1',
      targetOrganizationId: organization.id,
      targetOrganization: organization,
      targetSpaceId: null,
      targetUserId: null,
    };
    expect(await reads({ organization: 'admin' }, toToken)).toBe(true);
    expect(await reads({ organization: 'member' }, toToken)).toBe(false);
    expect(await reads({ organization: 'admin' }, { ...toToken, targetUserId: 'u8' })).toBe(false);
    expect(await reads({ otherOrganization: 'owner' }, toToken)).toBe(false);
  });

  it('an inquiry targeting the platform (admin) is resolved by a superadmin only', async () => {
    for (const inquiry of [createSpace, updateSpace]) {
      expect(can(await superadmin(), inquiry, 'resolve')).toBe(true);
      expect(
        can(await principal({ organization: 'owner', space: 'owner' }), inquiry, 'resolve'),
      ).toBe(false);
    }
  });

  it('changeEntitlements: reading an ancestor integration does not let a viewer send to a token they cannot read', async () => {
    const viewer = await principal({ organization: 'viewer' });
    const admin = await principal({ organization: 'admin' });
    const orgIntegration = {
      id: 'g1',
      ownerModel: 'Organization',
      organizationId: organization.id,
      organization,
    };
    const tokenOfIntegration = {
      id: 't1',
      ownerModel: 'Integration',
      integrationId: orgIntegration.id,
      organizationId: organization.id,
      organization,
      integration: orgIntegration,
    };
    const toToken = {
      type: 'changeEntitlements',
      sourceModel: 'User',
      sourceUserId: 'u1',
      sourceUser: { id: 'u1' },
      targetModel: 'Token',
      targetTokenId: tokenOfIntegration.id,
      targetToken: tokenOfIntegration,
      targetIntegrationId: orgIntegration.id,
      targetIntegration: orgIntegration,
      targetOrganizationId: organization.id,
      targetOrganization: organization,
    };
    expect(can(viewer, toToken, 'send')).toBe(false);
    expect(can(admin, toToken, 'send')).toBe(true);
  });
});
