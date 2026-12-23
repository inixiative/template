import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { Organization, OrganizationUser, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createToken,
} from '@template/db/test';
import { tokenRouter } from '#/modules/token';
import { createTestApp } from '#tests/createTestApp';
import { del } from '#tests/utils/request';

describe('OrganizationUser Token Permissions', () => {
  let db: ReturnType<typeof createTestApp>['db'];
  let org: Organization;

  // Users with different roles
  let ownerUser: User;
  let ownerOrgUser: OrganizationUser;
  let adminUser: User;
  let adminOrgUser: OrganizationUser;
  let memberUser: User;
  let memberOrgUser: OrganizationUser;

  beforeEach(async () => {
    const { entity: o } = await createOrganization();
    org = o;

    // Create users with different roles
    const { entity: ou1, context: c1 } = await createOrganizationUser(
      { role: 'owner' },
      { organization: org },
    );
    ownerOrgUser = ou1;
    ownerUser = c1.user;

    const { entity: ou2, context: c2 } = await createOrganizationUser(
      { role: 'admin' },
      { organization: org },
    );
    adminOrgUser = ou2;
    adminUser = c2.user;

    const { entity: ou3, context: c3 } = await createOrganizationUser(
      { role: 'member' },
      { organization: org },
    );
    memberOrgUser = ou3;
    memberUser = c3.user;

    db = createTestApp().db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const createApp = (user: User, orgUsers: OrganizationUser[]) =>
    createTestApp({
      mockUser: user,
      mockOrganizationUsers: orgUsers,
      mount: [(app) => app.route('/api/v1/token', tokenRouter)],
    });

  describe('Token Deletion', () => {
    it('owner can delete member token via org permission', async () => {
      const { entity: token } = await createToken(
        { ownerModel: 'OrganizationUser', role: 'member' },
        { organizationUser: memberOrgUser },
      );
      const { fetch } = createApp(ownerUser, [ownerOrgUser]);
      const response = await fetch(del(`/api/v1/token/${token.id}`));
      expect(response.status).toBe(204);
    });

    it("an admin does not revoke a member's token: only the owner cleans up members' things", async () => {
      const { entity: token } = await createToken(
        { ownerModel: 'OrganizationUser', role: 'member' },
        { organizationUser: memberOrgUser },
      );
      const { fetch } = createApp(adminUser, [adminOrgUser]);
      const response = await fetch(del(`/api/v1/token/${token.id}`));
      expect(response.status).toBe(403);
    });

    it('member cannot delete another member token', async () => {
      // Create another member
      const { entity: otherMemberOrgUser } = await createOrganizationUser(
        { role: 'member' },
        { organization: org },
      );
      const { entity: token } = await createToken(
        { ownerModel: 'OrganizationUser', role: 'member' },
        { organizationUser: otherMemberOrgUser },
      );
      const { fetch } = createApp(memberUser, [memberOrgUser]);
      const response = await fetch(del(`/api/v1/token/${token.id}`));
      expect(response.status).toBe(403);
    });
  });
});
