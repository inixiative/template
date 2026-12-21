import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  cacheKey,
  checkCache,
  db,
  type EntitlementInput,
  resourceOfModel,
  revive,
} from '@template/db';
import type {
  Entitlement,
  Organization,
  OrganizationUser,
  User,
} from '@template/db/generated/client/client';
import { EntitlementResourceModel } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createFlow,
  createIntegration,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createToken,
} from '@template/db/test';
import { memberSelfGrant, type Permix, toEntitlementInput } from '@template/permissions';
import { schemaMap } from '@template/permissions/rebac';
import { changeEntitlements } from '#/lib/permissions/changeEntitlements';
import { fetchPermixForUser } from '#/lib/permissions/userPermissions';
import { integrationRouter } from '#/modules/integration';
import { organizationUserRouter } from '#/modules/organizationUser';
import { createTestApp } from '#tests/createTestApp';
import { createKeyedToken } from '#tests/utils/createKeyedToken';
import { createTokenProbeApp } from '#tests/utils/createTokenProbeApp';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';
import {
  entitlementIds,
  grantEntitlements,
  heldEntitlements,
  revokeEntitlements,
} from '#tests/utils/entitlements';
import { get, patch } from '#tests/utils/request';

let organization: Organization;
let owner: { user: User; member: OrganizationUser; permix: Permix };

const organizationReadEntitlement = (): EntitlementInput =>
  entitlementInputFor('db:Organization', ['db:Organization', organization.id], ['read']);
const spaceReadEntitlement = (spaceId: string): EntitlementInput =>
  entitlementInputFor('db:Space', ['db:Space', spaceId], ['read']);

const rowsOf = (model: 'Token' | 'Integration' | 'OrganizationUser', id: string) =>
  db.withDeleted(() =>
    db.entitlement.findMany({
      where: { targetModel: model, targetId: id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
  );

beforeEach(async () => {
  ({ entity: organization } = await createOrganization());
  const { entity: member, context } = await createOrganizationUser(
    { role: 'owner' },
    { organization },
  );
  owner = { user: context.user, member, permix: (await fetchPermixForUser(context.user.id))! };
});

afterEach(async () => {
  await cleanupTouchedTables(db);
});

// why: Artifact models use ArtifactPermission for sharing, and nobody is granted a customer relationship yet: its parties hold it.
const RESOURCES_OUTSIDE_ENTITLEMENTS = new Set([
  'db:CustomerRelationship',
  'db:Artifact',
  'db:ArtifactPermission',
  'db:ArtifactPlacement',
  'db:FileVersion',
]);

describe('the entitlement table: the source names the anchor, the target holds it (Aron, 2026-11-02)', () => {
  it('the source and resource models are the rebac resources, one for one', () => {
    expect(Object.values(EntitlementResourceModel).map(resourceOfModel).sort()).toEqual(
      Object.keys(schemaMap.permissions)
        .filter((resource) => !RESOURCES_OUTSIDE_ENTITLEMENTS.has(resource))
        .sort(),
    );
  });

  it('one audit entry per row, on create-many and on delete-many', async () => {
    const { entity: space } = await createSpace({}, { organization });
    const { entity: integration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
      role: 'viewer',
    });
    const target = { model: 'Integration' as const, id: integration.id };
    await changeEntitlements(owner.permix, target, {
      add: [organizationReadEntitlement(), spaceReadEntitlement(space.id)],
    });
    const ids = (await rowsOf('Integration', integration.id)).map((row) => row.id);
    await changeEntitlements(owner.permix, target, { remove: ids });

    const audits = await db.auditLog.findMany({
      where: { subjectModel: 'Entitlement', subjectEntitlementId: { in: ids } },
    });
    expect(audits.filter((audit) => audit.action === 'create')).toHaveLength(2);
    expect(audits.filter((audit) => audit.action === 'delete')).toHaveLength(2);
  });

  it('a full delegate takes no entitlements', async () => {
    const { entity: integration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: owner.user.id,
      full: true,
    });
    await expect(
      changeEntitlements(
        owner.permix,
        { model: 'Integration', id: integration.id },
        { add: [organizationReadEntitlement()] },
      ),
    ).rejects.toThrow('full takes no entitlements');
  });
});

describe('rows live and die with their target', () => {
  it('tombstone with the target and revive with it; a row removed before stays removed', async () => {
    const { entity: space } = await createSpace({}, { organization });
    const { entity: integration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
      role: 'viewer',
      entitlements: [organizationReadEntitlement(), spaceReadEntitlement(space.id)],
    });
    const target = { model: 'Integration' as const, id: integration.id };
    const [removedFirst] = await entitlementIds(target, [spaceReadEntitlement(space.id)]);
    await changeEntitlements(owner.permix, target, { remove: [removedFirst!] });

    const removedAt = new Date();
    await db.integration.update({ where: { id: integration.id }, data: { deletedAt: removedAt } });
    const tombstoned = await rowsOf('Integration', integration.id);
    expect(tombstoned.every((row) => row.deletedAt != null)).toBe(true);
    expect(tombstoned.find((row) => row.id !== removedFirst)?.deletedAt).toEqual(removedAt);

    await revive(db.integration, { id: integration.id });
    expect(await heldEntitlements(target)).toEqual([organizationReadEntitlement()]);
  });

  it('a token never revives, and its rows stay dead when its member is revived', async () => {
    const { entity: member } = await createOrganizationUser({ role: 'member' }, { organization });
    const { entity: token } = await createToken(
      { ownerModel: 'OrganizationUser', role: null, entitlements: [organizationReadEntitlement()] },
      { organizationUser: member },
    );

    await db.organizationUser.update({ where: { id: member.id }, data: { deletedAt: new Date() } });
    await revive(db.organizationUser, { id: member.id });

    expect(await db.token.findUnique({ where: { id: token.id } })).toBeNull();
    expect((await rowsOf('Token', token.id)).map((row) => row.deletedAt != null)).toEqual([true]);
    expect(await heldEntitlements({ model: 'OrganizationUser', id: member.id })).toEqual([
      toEntitlementInput(memberSelfGrant('db:OrganizationUser', member)),
    ]);
  });
});

describe('a gone anchor is stamped on the row, like a rule reference target', () => {
  it('a tombstoned source sets sourceDeletedAt, a revived one clears it', async () => {
    const { entity: space } = await createSpace({}, { organization });
    const { entity: token } = await createToken(
      {
        ownerModel: 'Organization',
        role: 'viewer',
        entitlements: [spaceReadEntitlement(space.id)],
      },
      { organization },
    );
    const deletedAt = new Date();
    await db.space.update({ where: { id: space.id }, data: { deletedAt } });
    expect((await rowsOf('Token', token.id))[0]?.sourceDeletedAt).toEqual(deletedAt);

    await revive(db.space, { id: space.id });
    expect((await rowsOf('Token', token.id))[0]?.sourceDeletedAt).toBeNull();
  });

  it('a purged source nulls the typed FK and keeps sourceId; the row still dies with its target', async () => {
    const { entity: flow } = await createFlow({}, { user: owner.user });
    const { entity: token } = await createToken(
      {
        ownerModel: 'OrganizationUser',
        role: 'viewer',
        entitlements: [entitlementInputFor('db:Flow', ['db:Flow', flow.id], ['read'])],
      },
      { organizationUser: owner.member },
    );
    await db.flow.delete({ where: { id: flow.id } });

    const [purged] = await rowsOf('Token', token.id);
    expect(purged).toMatchObject({ sourceId: flow.id, sourceFlowId: null });

    await db.token.update({ where: { id: token.id }, data: { deletedAt: new Date() } });
    expect((await rowsOf('Token', token.id))[0]?.deletedAt).not.toBeNull();
  });
});

describe('the writer keeps its invariants under a lock on the target', () => {
  it('two writers adding the same entry at once store it once', async () => {
    const { entity: space } = await createSpace({}, { organization });
    const { entity: token } = await createToken(
      { ownerModel: 'Organization', role: 'viewer' },
      { organization },
    );
    const target = { model: 'Token' as const, id: token.id };

    await Promise.all([
      changeEntitlements(owner.permix, target, { add: [spaceReadEntitlement(space.id)] }),
      changeEntitlements(owner.permix, target, { add: [spaceReadEntitlement(space.id)] }),
    ]);
    expect(await heldEntitlements(target)).toEqual([spaceReadEntitlement(space.id)]);
  });

  it('a role-less delegate whose last rows are removed at once holds nothing; neither removal is refused', async () => {
    const { entity: space } = await createSpace({}, { organization });
    const { entity: token } = await createToken(
      {
        ownerModel: 'Organization',
        role: null,
        entitlements: [organizationReadEntitlement(), spaceReadEntitlement(space.id)],
      },
      { organization },
    );
    const target = { model: 'Token' as const, id: token.id };
    const [first, second] = (await rowsOf('Token', token.id)).map((row) => row.id);

    await Promise.all([
      changeEntitlements(owner.permix, target, { remove: [first!] }),
      changeEntitlements(owner.permix, target, { remove: [second!] }),
    ]);
    expect(await heldEntitlements(target)).toEqual([]);
  });

  it("the self-grant is refused to its own user's delete-many; only the member's tombstone takes it", async () => {
    const { entity: member, context } = await createOrganizationUser(
      { role: 'member' },
      { organization },
    );
    const app = createTestApp({
      mockUser: context.user,
      mockOrganizationUsers: [owner.member, member],
      mount: [(hono) => hono.route('/api/v1/organizationUser', organizationUserRouter)],
    });
    const target = { model: 'OrganizationUser' as const, id: member.id };
    const [selfGrant] = await entitlementIds(target, [
      toEntitlementInput(memberSelfGrant('db:OrganizationUser', member)),
    ]);
    expect((await revokeEntitlements(app, target, [selfGrant!])).status).toBe(422);
    expect(await heldEntitlements(target)).toEqual([
      toEntitlementInput(memberSelfGrant('db:OrganizationUser', member)),
    ]);
  });
});

describe('a revoked row is denied on the very next token request (cache)', () => {
  it('signing in with the token reads its rows again after the revoke', async () => {
    const { call, holds } = createTokenProbeApp();
    const { entity: space } = await createSpace({}, { organization });
    const { rawKey, entity: token } = await createKeyedToken(
      {
        ownerModel: 'OrganizationUser',
        role: null,
        entitlements: [spaceReadEntitlement(space.id), organizationReadEntitlement()],
      },
      { organizationUser: owner.member },
    );
    expect(await holds(rawKey, 'space', space.id, 'read')).toBe(true);

    const target = { model: 'Token' as const, id: token.id };
    await changeEntitlements(owner.permix, target, {
      remove: await entitlementIds(target, [spaceReadEntitlement(space.id)]),
    });

    expect(await holds(rawKey, 'space', space.id, 'read')).toBe(false);
    expect((await call(rawKey, 'GET', '/api/v1/probe/actor')).status).toBe(200);
  });
});

describe('the rows as a sub-resource of their holder', () => {
  const ownerApp = () =>
    createTestApp({
      mockUser: owner.user,
      mockOrganizationUsers: [owner.member],
      mount: [(hono) => hono.route('/api/v1/integration', integrationRouter)],
    });

  it('the holder is read with its rows as stored; a row id is what delete-many removes', async () => {
    const { entity: integration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
      role: 'viewer',
    });
    const target = { model: 'Integration' as const, id: integration.id };
    const app = ownerApp();
    const created = await grantEntitlements(app, target, [organizationReadEntitlement()]);
    expect(created.status).toBe(201);
    const granted = (await created.json()) as { data: Entitlement[] };
    const read = (await (await app.fetch(get(`/api/v1/integration/${integration.id}`))).json()) as {
      data: { targetEntitlements: Entitlement[] };
    };
    expect(read.data.targetEntitlements.map(({ id }) => id)).toEqual(
      granted.data.map(({ id }) => id),
    );
    expect(read.data.targetEntitlements[0]).toMatchObject({
      resource: 'Organization',
      actions: ['read'],
      sourceModel: 'Organization',
      sourceId: organization.id,
      targetModel: 'Integration',
      targetId: integration.id,
    });
    expect(
      (await revokeEntitlements(app, target, [read.data.targetEntitlements[0]!.id])).status,
    ).toBe(204);
    expect(await heldEntitlements(target)).toEqual([]);
  });

  it('an update that makes a delegate full answers without the rows it tombstoned', async () => {
    const { entity: integration } = await createIntegration({
      ownerModel: 'OrganizationUser',
      organizationId: organization.id,
      userId: owner.user.id,
      role: 'viewer',
      entitlements: [organizationReadEntitlement()],
    });
    const response = await ownerApp().fetch(
      patch(`/api/v1/integration/${integration.id}`, { full: true }),
    );
    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { data: { targetEntitlements: unknown[] } }).data
        .targetEntitlements,
    ).toEqual([]);
  });
});

describe('edges of the lifecycle the review found (2026-11-03)', () => {
  it('a role-less integration holding only rows revives with them', async () => {
    const { entity: integration } = await createIntegration({
      ownerModel: 'Organization',
      organizationId: organization.id,
      role: null,
      entitlements: [organizationReadEntitlement()],
    });
    await db.integration.update({ where: { id: integration.id }, data: { deletedAt: new Date() } });
    await revive(db.integration, { id: integration.id });
    expect(await heldEntitlements({ model: 'Integration', id: integration.id })).toEqual([
      organizationReadEntitlement(),
    ]);
  });

  it('a row whose anchor is gone can still be removed by whoever writes the holder', async () => {
    const { entity: space } = await createSpace({}, { organization });
    const { entity: token } = await createToken(
      {
        ownerModel: 'Organization',
        role: 'viewer',
        entitlements: [spaceReadEntitlement(space.id)],
      },
      { organization },
    );
    await db.space.update({ where: { id: space.id }, data: { deletedAt: new Date() } });
    const target = { model: 'Token' as const, id: token.id };
    const ids = (await rowsOf('Token', token.id)).map((row) => row.id);
    await changeEntitlements(owner.permix, target, { remove: ids });
    expect(await heldEntitlements(target)).toEqual([]);
  });
});

describe("an entitlement's where names rows as rule-reference edges", () => {
  const edgesTo = (spaceId: string) =>
    db.ruleReference.findMany({
      where: { sourceModel: 'Entitlement', targetModel: 'Space', targetId: spaceId },
    });

  it("a row's where names the space it pins; the edge goes with the row and comes back with it", async () => {
    const { entity: space } = await createSpace({}, { organization });
    const pinned = {
      ...entitlementInputFor(
        'db:Space',
        ['db:Organization', organization.id, 'organization'],
        ['read'],
      ),
      where: { field: 'id', operator: 'equals', value: space.id },
    };
    const { entity: member } = await createOrganizationUser(
      { role: 'member', entitlements: [pinned] },
      { organization },
    );
    expect(await edgesTo(space.id)).toHaveLength(1);

    await db.organizationUser.update({ where: { id: member.id }, data: { deletedAt: new Date() } });
    expect(await edgesTo(space.id)).toHaveLength(0);

    await revive(db.organizationUser, { id: member.id });
    expect(await edgesTo(space.id)).toHaveLength(1);
  });

  it('the self-grant has no where, so it names no row: its anchor is the member itself', async () => {
    const { entity: member } = await createOrganizationUser({ role: 'member' }, { organization });
    expect(
      await db.ruleReference.findMany({
        where: { sourceModel: 'Entitlement', targetModel: 'OrganizationUser', targetId: member.id },
      }),
    ).toEqual([]);
    expect(await rowsOf('OrganizationUser', member.id)).toMatchObject([
      { sourceModel: 'OrganizationUser', sourceId: member.id, sourcePath: null, where: null },
    ]);
  });
});

describe('a revoked token is refused at sign-in, even with its sign-in cached', () => {
  it('the token row cached under its keyHash is cleared when the token is revoked', async () => {
    const { call } = createTokenProbeApp();
    const { rawKey, entity: token } = await createKeyedToken(
      { ownerModel: 'OrganizationUser', role: null, entitlements: [organizationReadEntitlement()] },
      { organizationUser: owner.member },
    );
    const actorOf = async () =>
      (
        (await (await call(rawKey, 'GET', '/api/v1/probe/actor')).json()) as {
          actor: { model: string } | null;
        }
      ).actor?.model ?? null;
    expect(await actorOf()).toBe('Token');
    expect((await checkCache(cacheKey('Token', { keyHash: token.keyHash }))).state).not.toBe(
      'empty',
    );

    await db.token.update({ where: { id: token.id }, data: { deletedAt: new Date() } });
    expect(await actorOf()).toBeNull();
  });
});
