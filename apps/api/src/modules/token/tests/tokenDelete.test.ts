import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { Organization, OrganizationUser, User } from '@template/db/generated/client/client';
import { cleanupTouchedTables, createOrganizationUser, createToken } from '@template/db/test';
import { tokenRouter } from '#/modules/token';
import { createTestApp } from '#tests/createTestApp';
import { createKeyedToken } from '#tests/utils/createKeyedToken';
import { createTokenProbeApp } from '#tests/utils/createTokenProbeApp';
import { del } from '#tests/utils/request';

describe('DELETE /token/:id', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let orgUser: OrganizationUser;

  beforeEach(async () => {
    const { entity, context } = await createOrganizationUser({ role: 'admin' });
    orgUser = entity;
    user = context.user;
    org = context.organization;

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mount: [(app) => app.route('/api/v1/token', tokenRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('deletes your own token, your organization token and your member token', async () => {
    for (const { entity: token } of [
      await createToken({ ownerModel: 'User' }, { user }),
      await createToken({ ownerModel: 'Organization' }, { organization: org }),
      await createToken({ ownerModel: 'OrganizationUser' }, { organizationUser: orgUser }),
    ]) {
      const { status } = await fetch(del(`/api/v1/token/${token.id}`));
      expect([token.ownerModel, status]).toEqual([token.ownerModel, 204]);
      expect(await db.token.findUnique({ where: { id: token.id } })).toBeNull();
    }
  });
});

describe('a token deletes tokens: it only removes access (R84)', () => {
  const { call } = createTokenProbeApp((hono) => hono.route('/api/v1/token', tokenRouter));

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const memberToken = async (
    member: OrganizationUser,
    data: { role: 'admin' | 'viewer' | null; full?: boolean },
  ) => createKeyedToken({ ownerModel: 'OrganizationUser', ...data }, { organizationUser: member });

  it("a member's full token deletes another token of that member", async () => {
    const { entity: member } = await createOrganizationUser({ role: 'admin' });
    const { rawKey } = await memberToken(member, { role: null, full: true });
    const { entity: sibling } = await memberToken(member, { role: 'viewer' });
    expect((await call(rawKey, 'DELETE', `/api/v1/token/${sibling.id}`)).status).toBe(204);
  });

  it("a token cannot delete a token outside its owner's reach", async () => {
    const { entity: member, context } = await createOrganizationUser({ role: 'member' });
    const { rawKey } = await memberToken(member, { role: null, full: true });
    const { entity: other } = await createOrganizationUser(
      { role: 'member' },
      { organization: context.organization },
    );
    const { entity: theirs } = await memberToken(other, { role: 'viewer' });
    expect((await call(rawKey, 'DELETE', `/api/v1/token/${theirs.id}`)).status).toBe(403);
  });
});
