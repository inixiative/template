import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { CronJobScalarSchema, OrganizationScalarSchema, TokenScalarSchema } from '@template/db';
import type { CronJob, Organization, Token, User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createCronJob,
  createOrganization,
  createToken,
  createUser,
} from '@template/db/test';
import { contextResource } from '#/lib/context/contextResource';
import { readRoute, updateRoute } from '#/lib/routeTemplates';
import { makeController } from '#/lib/utils/makeController';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { Modules } from '#/modules/modules';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { useRealJobsQueue } from '#tests/utils/realJobsQueue';
import { get, parseSuccessBody, patch } from '#tests/utils/request';

useRealJobsQueue();

// Drives resourceContextMiddleware via the real readRoute template (which
// auto-attaches the middleware via prepareMiddleware) so the test surface
// matches what production code uses.
const orgReadRoute = readRoute({
  model: Modules.organization,
  public: true,
  responseSchema: OrganizationScalarSchema,
});

const orgReadController = makeController(orgReadRoute, async (c, respond) => {
  const resource = contextResource<'organization'>(c);
  return respond.ok(resource);
});

// CronJob has no deletedAt column — proves the soft-delete filter is only
// appended for models that carry one.
const cronJobReadRoute = readRoute({
  model: Modules.cronJob,
  public: true,
  responseSchema: CronJobScalarSchema,
});

const cronJobReadController = makeController(cronJobReadRoute, async (c, respond) => {
  const resource = contextResource<'cronJob'>(c);
  return respond.ok(resource);
});

// A route that may serve tombstones when the caller asks with ?includeDeleted=true.
const orgHistoryRoute = readRoute({
  model: Modules.organization,
  action: 'history',
  includeDeleted: true,
  public: true,
  responseSchema: OrganizationScalarSchema,
});

const orgHistoryController = makeController(orgHistoryRoute, async (c, respond) => {
  const resource = contextResource<'organization'>(c);
  return respond.ok(resource);
});

// A revive: a write that has to load the tombstone it brings back.
const orgReviveRoute = updateRoute({
  model: Modules.organization,
  action: 'revive',
  includeDeleted: true,
  public: true,
  bodySchema: OrganizationScalarSchema.pick({ name: true }),
  responseSchema: OrganizationScalarSchema,
});

const orgReviveController = makeController(orgReviveRoute, async (c, respond) => {
  const resource = contextResource<'organization'>(c);
  const revived = await c
    .get('db')
    .organization.update({ where: { id: resource.id }, data: { deletedAt: null } });
  return respond.ok(revived);
});

const tokenReadRoute = readRoute({
  model: Modules.token,
  public: true,
  responseSchema: TokenScalarSchema,
});

const tokenReadController = makeController(tokenReadRoute, async (c, respond) => {
  const resource = contextResource<'token'>(c);
  return respond.ok(resource);
});

const mountRoutes: MountFn = (app) => {
  const orgRouter = app.basePath('/api/v1/organization');
  orgRouter.openapi(orgReadRoute, orgReadController);
  orgRouter.openapi(orgHistoryRoute, orgHistoryController);
  orgRouter.openapi(orgReviveRoute, orgReviveController);

  app.basePath('/api/v1/cronJob').openapi(cronJobReadRoute, cronJobReadController);
  app.basePath('/api/v1/token').openapi(tokenReadRoute, tokenReadController);

  const adminRouter = app.basePath('/api/admin');
  adminRouter.use('*', validateSuperadmin);
  adminRouter.basePath('/organization').openapi(orgReadRoute, orgReadController);
};

describe('resourceContextMiddleware', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let adminFetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let deletedOrg: Organization;
  let cronJob: CronJob;

  beforeEach(async () => {
    const { entity: u } = await createUser();
    user = u;

    const { entity: superadmin } = await createUser({ platformRole: 'superadmin' });

    const { entity: o } = await createOrganization();
    org = o;

    const { entity: cj } = await createCronJob();
    cronJob = cj;

    const harness = createTestApp({
      mockUser: user,
      mount: [mountRoutes],
    });
    fetch = harness.fetch;
    db = harness.db;

    const adminHarness = createTestApp({
      mockUser: superadmin,
      mount: [mountRoutes],
    });
    adminFetch = adminHarness.fetch;

    const { entity: d } = await createOrganization();
    deletedOrg = await db.organization.update({
      where: { id: d.id },
      data: { deletedAt: new Date() },
    });
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('loads the resource into context when the id exists', async () => {
    const response = await fetch(get(`/api/v1/organization/${org.id}`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Organization>(response);
    expect(data.id).toBe(org.id);
    expect(data.name).toBe(org.name);
  });

  it('returns 400 when the id is not a uuidv7 (and no lookup query is set)', async () => {
    const response = await fetch(get('/api/v1/organization/not-a-uuid'));
    expect(response.status).toBe(400);
  });

  it('returns 404 when the uuid is well-formed but no row matches', async () => {
    const response = await fetch(get(`/api/v1/organization/${Bun.randomUUIDv7()}`));
    expect(response.status).toBe(404);
  });

  it('supports lookup by another field — `?lookup=slug` accepts non-uuid id', async () => {
    const response = await fetch(get(`/api/v1/organization/${org.slug}?lookup=slug`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Organization>(response);
    expect(data.id).toBe(org.id);
  });

  it('rejects lookup on sensitive, relation, non-string, or unknown fields with 400', async () => {
    const { entity: token } = await createToken({ ownerModel: 'User', userId: user.id });

    expect(
      (await fetch(get(`/api/v1/token/${encodeURIComponent(token.keyHash)}?lookup=keyHash`)))
        .status,
    ).toBe(400);
    expect((await fetch(get(`/api/v1/organization/${org.id}?lookup=spaces`))).status).toBe(400);
    expect((await fetch(get(`/api/v1/organization/${org.id}?lookup=createdAt`))).status).toBe(400);
    expect((await fetch(get(`/api/v1/organization/${org.id}?lookup=notAColumn`))).status).toBe(400);
    expect((await fetch(get(`/api/v1/organization/${org.id}?lookup=constructor`))).status).toBe(
      400,
    );
    const byName = await fetch(get(`/api/v1/token/${encodeURIComponent(token.name)}?lookup=name`));
    expect(byName.status).toBe(200);
    expect((await parseSuccessBody<Token>(byName)).data.id).toBe(token.id);
  });

  it('returns 404 for a soft-deleted resource when the caller is not a superadmin', async () => {
    const response = await fetch(get(`/api/v1/organization/${deletedOrg.id}`));
    expect(response.status).toBe(404);
  });

  it('returns 404 for a soft-deleted resource to a superadmin on a normal route', async () => {
    const response = await adminFetch(get(`/api/v1/organization/${deletedOrg.id}`));
    expect(response.status).toBe(404);
  });

  it('loads a soft-deleted resource for a superadmin on a superadmin endpoint', async () => {
    const response = await adminFetch(get(`/api/admin/organization/${deletedOrg.id}`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Organization>(response);
    expect(data.id).toBe(deletedOrg.id);
  });

  it('refuses a superadmin endpoint to a non-superadmin', async () => {
    const response = await fetch(get(`/api/admin/organization/${deletedOrg.id}`));
    expect(response.status).toBe(403);
  });

  it('loads a soft-deleted resource on a route that declares includeDeleted, only when asked', async () => {
    expect((await fetch(get(`/api/v1/organization/${deletedOrg.id}/history`))).status).toBe(404);
    expect(
      (await fetch(get(`/api/v1/organization/${deletedOrg.id}/history?includeDeleted=false`)))
        .status,
    ).toBe(404);

    const response = await fetch(
      get(`/api/v1/organization/${deletedOrg.id}/history?includeDeleted=true`),
    );
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<Organization>(response);
    expect(data.id).toBe(deletedOrg.id);
  });

  it('ignores ?includeDeleted on a route that does not declare it', async () => {
    const response = await fetch(get(`/api/v1/organization/${deletedOrg.id}?includeDeleted=true`));
    expect(response.status).toBe(404);
  });

  it('lets a write that declares includeDeleted revive its tombstone', async () => {
    const { entity: gone } = await createOrganization();
    await db.organization.update({ where: { id: gone.id }, data: { deletedAt: new Date() } });

    const response = await fetch(
      patch(`/api/v1/organization/${gone.id}/revive?includeDeleted=true`, { name: gone.name }),
    );
    expect(response.status).toBe(200);

    const stored = await db.organization.findUnique({ where: { id: gone.id } });
    expect(stored?.deletedAt).toBeNull();
  });

  it('leaves models without a deletedAt column unaffected', async () => {
    const response = await fetch(get(`/api/v1/cronJob/${cronJob.id}`));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<CronJob>(response);
    expect(data.id).toBe(cronJob.id);
  });
});
