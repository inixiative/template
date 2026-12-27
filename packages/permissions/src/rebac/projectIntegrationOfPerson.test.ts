import { describe, expect, it } from 'bun:test';
import type { HydratedRecord } from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import {
  ActorModel,
  applyPermissions,
  createPermissions,
  type Permix,
} from '@template/permissions/client';
import { check } from '@template/permissions/rebac/check';
import { permissionsOfUser } from '@template/permissions/roles/permissionsOfUser';

const organization = { id: 'org' };
const member = { id: 'member' };

const membershipOf = (user: { id: string }, role: Role) => ({
  id: `membership-${user.id}`,
  role,
  organizationId: organization.id,
  userId: user.id,
  organization,
  user,
});

const actingAs = async (userId: string, role: Role): Promise<Permix> => {
  const permix = createPermissions();
  await applyPermissions(
    permix,
    permissionsOfUser(userId, [membershipOf({ id: userId }, role)] as never, []),
  );
  permix.setActor({ model: ActorModel.User, record: { id: userId } });
  return permix;
};

const organizationProject = {
  id: 'project',
  readAccess: 'tenant',
  operateAccess: 'tenant',
  ownerModel: 'Organization',
  organizationId: organization.id,
  organization,
  userId: null,
};
const closedProject = { ...organizationProject, id: 'closed', operateAccess: 'private' };
const membersProject = {
  ...organizationProject,
  id: 'members',
  ownerModel: 'OrganizationUser',
  userId: member.id,
  user: member,
  organizationUser: membershipOf(member, Role.member),
};

const membersIntegration = (provider: string) => ({
  id: `members-${provider}`,
  provider,
  ownerModel: 'OrganizationUser',
  organizationId: organization.id,
  organization,
  userId: member.id,
  user: member,
  organizationUser: membershipOf(member, Role.member),
});
const sharedIntegration = {
  id: 'shared-integration',
  provider: 'slack',
  ownerModel: 'Organization',
  organizationId: organization.id,
  organization,
  userId: null,
};

const linkActions = (
  permix: Permix,
  project: { id: string },
  integration: { id: string },
): string[] =>
  ['create', 'manage', 'operate', 'read', 'delete'].filter((action) =>
    check(
      permix,
      'projectIntegration',
      {
        id: 'link',
        projectId: project.id,
        project,
        integrationId: integration.id,
        integration,
      } as unknown as HydratedRecord,
      action,
    ),
  );

const everyAction = ['create', 'manage', 'operate', 'read', 'delete'];

describe("a person's integration on a project no person owns", () => {
  it('is linked and run by that person', async () => {
    const permix = await actingAs(member.id, Role.member);
    expect(linkActions(permix, organizationProject, membersIntegration('slack'))).toEqual(
      everyAction,
    );
  });

  it('needs operate on the project, and leaves only removal without it', async () => {
    const personalMember = await actingAs(member.id, Role.member);
    expect(linkActions(personalMember, closedProject, membersIntegration('slack'))).toEqual([
      'read',
      'delete',
    ]);
    const viewer = await actingAs(member.id, Role.viewer);
    expect(linkActions(viewer, organizationProject, membersIntegration('slack'))).toEqual([
      'read',
      'delete',
    ]);
  });

  it('refuses a bare User integration on a shared project for everyone', async () => {
    const userIntegration = {
      id: 'personal-user-integration',
      provider: 'slack',
      ownerModel: 'User',
      organizationId: null,
      spaceId: null,
      userId: member.id,
      user: member,
    };
    expect(
      linkActions(await actingAs(member.id, Role.member), organizationProject, userIntegration),
    ).toEqual(['read', 'delete']);
    expect(
      linkActions(await actingAs('admin', Role.admin), organizationProject, userIntegration),
    ).toEqual(['read', 'delete']);
  });

  it('is seen and removed by an admin, never run', async () => {
    const admin = await actingAs('admin', Role.admin);
    expect(linkActions(admin, organizationProject, membersIntegration('slack'))).toEqual([
      'read',
      'delete',
    ]);
  });

  it('is only seen by another member', async () => {
    const coworker = await actingAs('coworker', Role.member);
    expect(linkActions(coworker, organizationProject, membersIntegration('slack'))).toEqual([
      'read',
    ]);
  });
});

describe('a delegate of that person', () => {
  const holding = async (onIntegration: 'operate' | 'manage') => {
    const integration = membersIntegration('slack');
    const delegate = createPermissions();
    await delegate.setup(
      [
        { resource: 'db:Project', id: organizationProject.id, actions: { manage: true } },
        { resource: 'db:Integration', id: integration.id, actions: { [onIntegration]: true } },
      ],
      { owner: await actingAs(member.id, Role.owner) },
    );
    return linkActions(delegate, organizationProject, integration);
  };

  it('links only what it may then manage', async () => {
    expect(await holding('manage')).toEqual(everyAction);
    expect(await holding('operate')).toEqual(['read', 'delete']);
  });
});

describe('every other link keeps the project’s own rules', () => {
  it('a shared integration is managed by an admin and operated by a member', async () => {
    expect(
      linkActions(await actingAs('admin', Role.admin), organizationProject, sharedIntegration),
    ).toEqual(everyAction);
    expect(
      linkActions(await actingAs('coworker', Role.member), organizationProject, sharedIntegration),
    ).toEqual(['operate', 'read']);
  });

  it("a person's integration on their own project", async () => {
    const permix = await actingAs(member.id, Role.member);
    expect(linkActions(permix, membersProject, membersIntegration('github'))).toEqual(everyAction);
    expect(
      linkActions(
        await actingAs('coworker', Role.member),
        membersProject,
        membersIntegration('github'),
      ),
    ).toEqual(['operate', 'read']);
  });
});

describe('a resource attached to a link', () => {
  const canAttach = (permix: Permix, integration: { id: string }, linked: boolean) =>
    check(
      permix,
      'projectIntegrationResource',
      {
        id: '',
        projectId: organizationProject.id,
        project: organizationProject,
        integrationResourceId: 'resource',
        integrationResource: {
          id: 'resource',
          status: 'tracked',
          integrationId: integration.id,
          integration,
        },
        projectIntegrationId: linked ? 'link' : null,
        projectIntegration: linked
          ? { id: 'link', project: organizationProject, integration }
          : null,
      } as unknown as HydratedRecord,
      'create',
    );

  it("takes a member's own resource through their own link only", async () => {
    const permix = await actingAs(member.id, Role.member);
    expect(canAttach(permix, membersIntegration('slack'), true)).toBe(true);
    expect(canAttach(permix, membersIntegration('slack'), false)).toBe(false);
    expect(canAttach(permix, sharedIntegration, true)).toBe(false);
  });

  it("refuses an admin a member's resource", async () => {
    const permix = await actingAs('admin', Role.admin);
    expect(canAttach(permix, membersIntegration('slack'), true)).toBe(false);
    expect(canAttach(permix, sharedIntegration, true)).toBe(true);
  });
});
