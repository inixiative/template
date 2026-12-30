import { describe, expect, it } from 'bun:test';
import { check as checkCondition } from '@inixiative/json-rules';
import type { HydratedRecord } from '@template/db';
import {
  ActorModel,
  applyPermissions,
  createPermissions,
  permissionsOfUser,
} from '@template/permissions';
import { admittedRecords, check } from '@template/permissions/rebac';

const createUserPermix = async (
  userId: string,
  organizations: { organizationId: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[] = [],
  spaces: { spaceId: string; role: 'owner' | 'admin' | 'member' | 'viewer' }[] = [],
) => {
  const permix = createPermissions();
  permix.setActor({ model: ActorModel.User, record: { id: userId } });
  await applyPermissions(permix, permissionsOfUser(userId, organizations, spaces));
  return permix;
};

const createSuperadminPermix = () => {
  const permix = createPermissions();
  permix.setSuperadmin(true);
  return permix;
};

describe('db:CommunicationLog read permissions', () => {
  it('enforces operate on User/Organization/Space and member-operate or tenant-owner on member senders', async () => {
    const ownerPermix = await createUserPermix(
      'u-owner',
      [{ organizationId: 'o1', role: 'owner' }],
      [{ spaceId: 's1', role: 'owner' }],
    );
    const adminPermix = await createUserPermix(
      'u-admin',
      [{ organizationId: 'o1', role: 'admin' }],
      [{ spaceId: 's1', role: 'admin' }],
    );
    const memberPermix = await createUserPermix(
      'u-member',
      [{ organizationId: 'o1', role: 'member' }],
      [{ spaceId: 's1', role: 'member' }],
    );
    const viewerPermix = await createUserPermix(
      'u-viewer',
      [{ organizationId: 'o1', role: 'viewer' }],
      [{ spaceId: 's1', role: 'viewer' }],
    );
    const outsiderPermix = await createUserPermix('u-other');
    const superadminPermix = createSuperadminPermix();

    const userRow: HydratedRecord = {
      id: 'l-user',
      senderModel: 'User',
      senderUserId: 'u-member',
      senderUser: { id: 'u-member' },
    };
    const orgRow: HydratedRecord = {
      id: 'l-org',
      senderModel: 'Organization',
      senderOrganizationId: 'o1',
      senderOrganization: { id: 'o1' },
    };
    const spaceRow: HydratedRecord = {
      id: 'l-space',
      senderModel: 'Space',
      senderOrganizationId: 'o1',
      senderSpaceId: 's1',
      senderSpace: { id: 's1', organizationId: 'o1', organization: { id: 'o1' } },
    };
    const orgUserRow: HydratedRecord = {
      id: 'l-ou',
      senderModel: 'OrganizationUser',
      senderOrganizationId: 'o1',
      senderUserId: 'u-member',
      senderOrganizationUser: {
        id: 'ou-member',
        organizationId: 'o1',
        userId: 'u-member',
        user: { id: 'u-member' },
        organization: { id: 'o1' },
      },
    };
    const spaceUserRow: HydratedRecord = {
      id: 'l-su',
      senderModel: 'SpaceUser',
      senderOrganizationId: 'o1',
      senderSpaceId: 's1',
      senderUserId: 'u-member',
      senderSpaceUser: {
        id: 'su-member',
        organizationId: 'o1',
        spaceId: 's1',
        userId: 'u-member',
        user: { id: 'u-member' },
        space: { id: 's1', organizationId: 'o1', organization: { id: 'o1' } },
      },
    };
    const platformRow: HydratedRecord = { id: 'l-platform', senderModel: 'platform' };

    expect(check(memberPermix, 'communicationLog', userRow, 'read')).toBe(true);
    expect(check(outsiderPermix, 'communicationLog', userRow, 'read')).toBe(false);

    expect(check(ownerPermix, 'communicationLog', orgRow, 'read')).toBe(true);
    expect(check(adminPermix, 'communicationLog', orgRow, 'read')).toBe(true);
    expect(check(memberPermix, 'communicationLog', orgRow, 'read')).toBe(true);
    expect(check(viewerPermix, 'communicationLog', orgRow, 'read')).toBe(false);
    expect(check(outsiderPermix, 'communicationLog', orgRow, 'read')).toBe(false);

    expect(check(ownerPermix, 'communicationLog', spaceRow, 'read')).toBe(true);
    expect(check(adminPermix, 'communicationLog', spaceRow, 'read')).toBe(true);
    expect(check(memberPermix, 'communicationLog', spaceRow, 'read')).toBe(true);
    expect(check(viewerPermix, 'communicationLog', spaceRow, 'read')).toBe(false);
    expect(check(outsiderPermix, 'communicationLog', spaceRow, 'read')).toBe(false);

    expect(check(memberPermix, 'communicationLog', orgUserRow, 'read')).toBe(true);
    expect(check(ownerPermix, 'communicationLog', orgUserRow, 'read')).toBe(true);
    expect(check(adminPermix, 'communicationLog', orgUserRow, 'read')).toBe(false);
    expect(check(viewerPermix, 'communicationLog', orgUserRow, 'read')).toBe(false);
    expect(check(outsiderPermix, 'communicationLog', orgUserRow, 'read')).toBe(false);

    expect(check(memberPermix, 'communicationLog', spaceUserRow, 'read')).toBe(true);
    expect(check(ownerPermix, 'communicationLog', spaceUserRow, 'read')).toBe(true);
    expect(check(adminPermix, 'communicationLog', spaceUserRow, 'read')).toBe(false);
    expect(check(viewerPermix, 'communicationLog', spaceUserRow, 'read')).toBe(false);

    expect(check(ownerPermix, 'communicationLog', platformRow, 'read')).toBe(false);
    expect(check(superadminPermix, 'communicationLog', platformRow, 'read')).toBe(true);

    const rows = [userRow, orgRow, spaceRow, orgUserRow, spaceUserRow, platformRow];
    for (const permix of [ownerPermix, adminPermix, memberPermix, viewerPermix, outsiderPermix]) {
      const condition = admittedRecords(permix, 'communicationLog', 'read');
      for (const row of rows) {
        expect(checkCondition(condition, row) === true).toBe(
          check(permix, 'communicationLog', row, 'read'),
        );
      }
    }
  });
});

describe('db:EmailTemplate and db:EmailComponent member create permissions', () => {
  it('allows member+ to create at own OrganizationUser/SpaceUser while refusing viewers and admins for others', async () => {
    const adminPermix = await createUserPermix(
      'u-admin',
      [{ organizationId: 'o1', role: 'admin' }],
      [{ spaceId: 's1', role: 'admin' }],
    );
    const memberPermix = await createUserPermix(
      'u-member',
      [{ organizationId: 'o1', role: 'member' }],
      [{ spaceId: 's1', role: 'member' }],
    );
    const viewerPermix = await createUserPermix(
      'u-viewer',
      [{ organizationId: 'o1', role: 'viewer' }],
      [{ spaceId: 's1', role: 'viewer' }],
    );

    const memberOrgUserRow: HydratedRecord = {
      id: '',
      ownerModel: 'OrganizationUser',
      organizationId: 'o1',
      userId: 'u-member',
      organization: { id: 'o1' },
      organizationUser: {
        id: 'ou-member',
        organizationId: 'o1',
        userId: 'u-member',
        user: { id: 'u-member' },
        organization: { id: 'o1' },
      },
    };
    const viewerOrgUserRow: HydratedRecord = {
      id: '',
      ownerModel: 'OrganizationUser',
      organizationId: 'o1',
      userId: 'u-viewer',
      organization: { id: 'o1' },
      organizationUser: {
        id: 'ou-viewer',
        organizationId: 'o1',
        userId: 'u-viewer',
        user: { id: 'u-viewer' },
        organization: { id: 'o1' },
      },
    };
    const memberSpaceUserRow: HydratedRecord = {
      id: '',
      ownerModel: 'SpaceUser',
      organizationId: 'o1',
      spaceId: 's1',
      userId: 'u-member',
      organization: { id: 'o1' },
      space: { id: 's1', organizationId: 'o1', organization: { id: 'o1' } },
      spaceUser: {
        id: 'su-member',
        organizationId: 'o1',
        spaceId: 's1',
        userId: 'u-member',
        user: { id: 'u-member' },
        space: { id: 's1', organizationId: 'o1', organization: { id: 'o1' } },
      },
    };

    for (const model of ['emailTemplate', 'emailComponent'] as const) {
      expect(check(memberPermix, model, memberOrgUserRow, 'create')).toBe(true);
      expect(check(memberPermix, model, memberSpaceUserRow, 'create')).toBe(true);
      expect(check(viewerPermix, model, viewerOrgUserRow, 'create')).toBe(false);
      expect(check(adminPermix, model, memberOrgUserRow, 'create')).toBe(false);
      expect(check(adminPermix, model, memberSpaceUserRow, 'create')).toBe(false);
    }
  });
});
