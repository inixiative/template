import { afterEach, describe, expect, it } from 'bun:test';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from '@hono/zod-openapi';
import { Operator } from '@inixiative/json-rules';
import {
  db,
  isAccessorName,
  polymorphicAxis,
  relationsOfModel,
  relationToOwnerOrThrow,
  sideKeyColumns,
  toModelName,
} from '@template/db';
import type { User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { toEntitlementInput } from '@template/permissions';
import { app } from '#/app';
import { createRoute } from '#/lib/routeTemplates';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import { AUTH_PROBE_HEADER, AUTH_PROBE_SECRET } from '#/lib/utils/authProbe';
import { hasMakeControllerPlan, makeController } from '#/lib/utils/makeController';
import { Modules } from '#/modules/modules';
import { createTestApp } from '#tests/createTestApp';
import { createKeyedToken } from '#tests/utils/createKeyedToken';
import { createUserJwt } from '#tests/utils/createUserJwt';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const CLEAN_MJML = `<mjml><mj-head><mj-preview>Hi</mj-preview></mj-head><mj-body><mj-section><mj-column><mj-text>Hello ${tokenGuardedByPresenceCheck('recipient.name', 'there')}</mj-text><mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>`;

const jwtHeaders = async (user: User): Promise<Record<string, string>> => ({
  authorization: (await createUserJwt(user)).authorization,
});

const jsonPost = async (
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<Response> =>
  app.request(`/api/v1${path}`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('post-body and post-query create authorization', () => {
  describe('field-scoped entitlements and tenant rules on create, preview, and lens', () => {
    it('evaluates a slug-prefix create entitlement on EmailTemplate create, preview, and GET lens', async () => {
      const { entity: org } = await createOrganization();
      const { context } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:EmailTemplate',
              anchor: { resource: 'db:Organization', id: org.id, path: 'organization' },
              where: { field: 'slug', operator: Operator.startsWith, value: 'campaign-' },
              actions: { create: true },
            }),
          ],
        },
        { organization: org },
      );
      const headers = await jwtHeaders(context.user);
      const seq = nextFactorySequenceNumber();

      const matchingCreate = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `campaign-welcome-${seq}`,
          name: 'Campaign Welcome',
          subject: 'Hello',
          mjml: CLEAN_MJML,
        },
        headers,
      );
      expect(matchingCreate.status).toBe(201);

      const nonMatchingCreate = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `transactional-welcome-${seq}`,
          name: 'Transactional Welcome',
          subject: 'Hello',
          mjml: CLEAN_MJML,
        },
        headers,
      );
      expect(nonMatchingCreate.status).toBe(403);

      const matchingPreview = await jsonPost(
        `/organization/${org.id}/emailTemplates/preview`,
        { slug: `campaign-preview-${seq}`, subject: 'Hello', mjml: CLEAN_MJML },
        headers,
      );
      expect(matchingPreview.status).toBe(200);

      const nonMatchingPreview = await jsonPost(
        `/organization/${org.id}/emailTemplates/preview`,
        { slug: `other-preview-${seq}`, subject: 'Hello', mjml: CLEAN_MJML },
        headers,
      );
      expect(nonMatchingPreview.status).toBe(403);

      const matchingLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/lens?slug=campaign-lens-${seq}`,
        { headers },
      );
      expect(matchingLens.status).toBe(200);

      const nonMatchingLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/lens?slug=other-lens-${seq}`,
        { headers },
      );
      expect(nonMatchingLens.status).toBe(403);
    });

    it('evaluates a slug-prefix tenantPermissionRules create rule on EmailTemplate create and lens', async () => {
      const { entity: org } = await createOrganization({
        tenantPermissionRules: {
          'db:EmailTemplate': {
            create: {
              all: [
                { rel: 'organization', action: 'read' },
                { rule: { field: 'slug', operator: Operator.startsWith, value: 'campaign-' } },
              ],
            },
          },
        },
      });
      const { entity: viewerMember, context: viewerContext } = await createOrganizationUser(
        { role: 'viewer' },
        { organization: org },
      );
      const { entity: outsider } = await createUser();
      const viewerHeaders = await jwtHeaders(viewerContext.user);
      const outsiderHeaders = await jwtHeaders(outsider);
      const seq = nextFactorySequenceNumber();

      const matching = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `campaign-tenant-${seq}`,
          name: 'Tenant Campaign',
          subject: 'Hi',
          mjml: CLEAN_MJML,
        },
        viewerHeaders,
      );
      expect(matching.status).toBe(201);

      const nonMatching = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `system-tenant-${seq}`,
          name: 'Tenant System',
          subject: 'Hi',
          mjml: CLEAN_MJML,
        },
        viewerHeaders,
      );
      expect(nonMatching.status).toBe(403);

      const outsiderAttempt = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `campaign-outsider-${seq}`,
          name: 'Outsider Campaign',
          subject: 'Hi',
          mjml: CLEAN_MJML,
        },
        outsiderHeaders,
      );
      expect(outsiderAttempt.status).toBe(403);

      const spaceResult = await createSpace({}, { organization: org });
      await createSpaceUser(
        { role: 'viewer' },
        {
          organization: org,
          organizationUser: viewerMember,
          space: spaceResult.entity,
          user: viewerContext.user,
        },
      );
      const spaceLensAllowed = await app.request(
        `/api/v1/space/${spaceResult.entity.id}/emailTemplate/lens?slug=campaign-space-${seq}`,
        { headers: viewerHeaders },
      );
      expect(spaceLensAllowed.status).toBe(200);

      const spaceLensDenied = await app.request(
        `/api/v1/space/${spaceResult.entity.id}/emailTemplate/lens?slug=other-space-${seq}`,
        { headers: viewerHeaders },
      );
      expect(spaceLensDenied.status).toBe(403);
    });

    it('applies the Zod default locale ("en") before checking create rules on create, preview, and lens', async () => {
      const { entity: org } = await createOrganization();
      const { context } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:EmailTemplate',
              anchor: { resource: 'db:Organization', id: org.id, path: 'organization' },
              where: { field: 'locale', operator: Operator.equals, value: 'en' },
              actions: { create: true },
            }),
          ],
        },
        { organization: org },
      );
      const headers = await jwtHeaders(context.user);
      const seq = nextFactorySequenceNumber();

      const omittedLocaleCreate = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `default-locale-${seq}`,
          name: 'English Default',
          subject: 'Hi',
          mjml: CLEAN_MJML,
        },
        headers,
      );
      expect(omittedLocaleCreate.status).toBe(201);

      const frenchCreate = await jsonPost(
        `/organization/${org.id}/emailTemplates`,
        {
          slug: `french-locale-${seq}`,
          locale: 'fr',
          name: 'French',
          subject: 'Bonjour',
          mjml: CLEAN_MJML,
        },
        headers,
      );
      expect(frenchCreate.status).toBe(403);

      const omittedLocalePreview = await jsonPost(
        `/organization/${org.id}/emailTemplates/preview`,
        { slug: `default-locale-preview-${seq}`, subject: 'Hi', mjml: CLEAN_MJML },
        headers,
      );
      expect(omittedLocalePreview.status).toBe(200);

      const frenchPreview = await jsonPost(
        `/organization/${org.id}/emailTemplates/preview`,
        { slug: `french-preview-${seq}`, locale: 'fr', subject: 'Bonjour', mjml: CLEAN_MJML },
        headers,
      );
      expect(frenchPreview.status).toBe(403);

      const omittedLocaleLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/lens?slug=default-locale-lens-${seq}`,
        { headers },
      );
      expect(omittedLocaleLens.status).toBe(200);

      const frenchLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/lens?slug=french-lens-${seq}&locale=fr`,
        { headers },
      );
      expect(frenchLens.status).toBe(403);
    });

    it('rejects a null-check create rule when the body supplies a non-null value', async () => {
      const { entity: org } = await createOrganization();
      const { context } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:Contact',
              anchor: { resource: 'db:Organization', id: org.id, path: 'organization' },
              where: {
                all: [
                  { field: 'id', operator: Operator.exists },
                  { field: 'label', operator: Operator.equals, value: null },
                ],
              },
              actions: { create: true },
            }),
          ],
        },
        { organization: org },
      );
      const headers = await jwtHeaders(context.user);
      const seq = nextFactorySequenceNumber();

      const withNullLabel = await jsonPost(
        `/organization/${org.id}/contacts`,
        {
          type: 'linkedin',
          value: { url: `https://linkedin.com/in/null-label-${seq}` },
          label: null,
        },
        headers,
      );
      expect(withNullLabel.status).toBe(201);

      const withNonNullLabel = await jsonPost(
        `/organization/${org.id}/contacts`,
        {
          type: 'linkedin',
          value: { url: `https://linkedin.com/in/nonnull-label-${seq}` },
          label: 'vip',
        },
        headers,
      );
      expect(withNonNullLabel.status).toBe(403);
    });
  });

  describe('many: true batch authorization', () => {
    it('rejects the entire batch before running the handler when any item fails create authorization', async () => {
      const { entity: org } = await createOrganization();
      const { entity: member, context } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:Contact',
              anchor: { resource: 'db:Organization', id: org.id, path: 'organization' },
              where: { field: 'label', operator: Operator.startsWith, value: 'support-' },
              actions: { create: true },
            }),
          ],
        },
        { organization: org },
      );

      let handlerRuns = 0;
      const batchRoute = createRoute({
        model: Modules.organization,
        submodel: Modules.contact,
        submodelPermission: 'create',
        many: true,
        bodySchema: z.object({ label: z.string() }),
        responseSchema: z.object({ label: z.string() }),
      });
      const batchController = makeController(batchRoute, (c, respond) => {
        handlerRuns += 1;
        return respond.created(c.req.valid('json'));
      });

      const { fetch } = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [member],
        mount: [
          (testApp) =>
            testApp.basePath('/api/v1/organization').openapi(batchRoute, batchController),
        ],
      });

      const mixed = await fetch(
        new Request(`http://localhost/api/v1/organization/${org.id}/contacts`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([{ label: 'support-1' }, { label: 'sales-2' }]),
        }),
      );
      expect(mixed.status).toBe(403);
      expect(handlerRuns).toBe(0);

      const allAllowed = await fetch(
        new Request(`http://localhost/api/v1/organization/${org.id}/contacts`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify([{ label: 'support-1' }, { label: 'support-2' }]),
        }),
      );
      expect(allAllowed.status).toBe(201);
      expect(handlerRuns).toBe(1);
    });
  });

  describe('security invariants against smuggled draft fields and probes', () => {
    it('ignores smuggled permissionRules: { create: true } and owner FKs even on a passthrough body schema', async () => {
      const { entity: org } = await createOrganization();
      const { entity: outsider } = await createUser();

      let handlerRuns = 0;
      const passthroughRoute = createRoute({
        model: Modules.organization,
        submodel: Modules.contact,
        submodelPermission: 'create',
        bodySchema: z.object({ label: z.string() }).passthrough(),
        responseSchema: z.object({ label: z.string() }),
      });
      const passthroughController = makeController(passthroughRoute, (c, respond) => {
        handlerRuns += 1;
        return respond.created({ label: c.req.valid('json').label });
      });

      const { fetch } = createTestApp({
        mockUser: outsider,
        mockOrganizationUsers: [],
        mount: [
          (testApp) =>
            testApp
              .basePath('/api/v1/organization')
              .openapi(passthroughRoute, passthroughController),
        ],
      });

      const smuggledRules = await fetch(
        new Request(`http://localhost/api/v1/organization/${org.id}/contacts`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            label: 'pwn',
            permissionRules: { create: true },
          }),
        }),
      );
      expect(smuggledRules.status).toBe(403);
      expect(handlerRuns).toBe(0);

      const smuggledOwner = await fetch(
        new Request(`http://localhost/api/v1/organization/${org.id}/contacts`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            label: 'pwn',
            ownerModel: 'User',
            userId: outsider.id,
            user: { id: outsider.id },
          }),
        }),
      );
      expect(smuggledOwner.status).toBe(403);
      expect(handlerRuns).toBe(0);
    });

    it('rejects anonymous callers with 401 before body or query parsing on deferred create routes', async () => {
      const { entity: org } = await createOrganization();

      expect((await jsonPost('/organization', {})).status).toBe(401);
      expect((await jsonPost(`/organization/${org.id}/contacts`, {})).status).toBe(401);
      expect((await jsonPost(`/organization/${org.id}/tokens`, {})).status).toBe(401);
      expect((await app.request(`/api/v1/organization/${org.id}/emailTemplate/lens`)).status).toBe(
        401,
      );
    });

    it('fails closed with 403 on WS isAuthProbe requests to deferred create routes', async () => {
      const { entity: org } = await createOrganization();
      const { context } = await createOrganizationUser({ role: 'owner' }, { organization: org });
      const probeHeaders = {
        ...(await jwtHeaders(context.user)),
        [AUTH_PROBE_HEADER]: AUTH_PROBE_SECRET,
      };
      const seq = nextFactorySequenceNumber();

      expect(
        (await jsonPost('/organization', { name: `Org ${seq}`, slug: `org-${seq}` }, probeHeaders))
          .status,
      ).toBe(403);

      expect(
        (
          await jsonPost(
            `/organization/${org.id}/contacts`,
            { type: 'email', value: `probe-${seq}@example.com` },
            probeHeaders,
          )
        ).status,
      ).toBe(403);

      expect(
        (
          await jsonPost(
            `/organization/${org.id}/tokens`,
            { name: `Probe Token ${seq}`, role: 'admin' },
            probeHeaders,
          )
        ).status,
      ).toBe(403);

      expect(
        (
          await app.request(`/api/v1/organization/${org.id}/emailTemplate/lens?slug=welcome`, {
            headers: probeHeaders,
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await app.request(`/api/v1/organization/${org.id}/contacts`, {
            headers: probeHeaders,
          })
        ).status,
      ).toBe(204);
    });
  });

  describe('root POST /api/v1/organization (permission: create)', () => {
    it('admits a user JWT and a user-owned token, denies an organization-owned token, and 401s anonymous', async () => {
      const { entity: user } = await createUser();
      const { entity: org } = await createOrganization();
      await createOrganizationUser({ role: 'owner' }, { organization: org, user });

      const userToken = await createKeyedToken({ ownerModel: 'User', role: 'owner' }, { user });
      const orgToken = await createKeyedToken(
        { ownerModel: 'Organization', role: 'owner' },
        { organization: org },
      );
      const seq = nextFactorySequenceNumber();

      const byJwt = await jsonPost(
        '/organization',
        { name: `JWT Org ${seq}`, slug: `jwt-org-${seq}` },
        await jwtHeaders(user),
      );
      expect(byJwt.status).toBe(201);

      const byUserToken = await jsonPost(
        '/organization',
        { name: `Token Org ${seq}`, slug: `token-org-${seq}` },
        { authorization: `Bearer ${userToken.rawKey}` },
      );
      expect(byUserToken.status).toBe(201);

      const byOrgToken = await jsonPost(
        '/organization',
        { name: `Org Token Org ${seq}`, slug: `org-token-org-${seq}` },
        { authorization: `Bearer ${orgToken.rawKey}` },
      );
      expect(byOrgToken.status).toBe(403);

      const anonymous = await jsonPost('/organization', {
        name: `Anon Org ${seq}`,
        slug: `anon-org-${seq}`,
      });
      expect(anonymous.status).toBe(401);
    });
  });

  describe('fail-closed wiring and schema invariants across every module route', () => {
    const modulesRoot = resolve(import.meta.dirname, '../../modules');

    const loadAllModuleRoutePairs = async () => {
      const pairs: {
        moduleName: string;
        baseName: string;
        route: RouteArgs & {
          operationId?: string;
          request?: {
            body?: { content?: { 'application/json'?: { schema?: unknown } } };
            query?: unknown;
          };
        };
        controller: unknown;
      }[] = [];

      for (const moduleEntry of readdirSync(modulesRoot, { withFileTypes: true })) {
        if (!moduleEntry.isDirectory()) continue;
        const routesDir = resolve(modulesRoot, moduleEntry.name, 'routes');
        const controllersDir = resolve(modulesRoot, moduleEntry.name, 'controllers');
        let routeFiles: string[];
        try {
          routeFiles = readdirSync(routesDir).filter(
            (file) => file.endsWith('.ts') && !file.endsWith('.test.ts'),
          );
        } catch {
          continue;
        }
        for (const file of routeFiles) {
          const baseName = file.replace('.ts', '');
          const routeMod = await import(resolve(routesDir, file));
          const controllerMod = await import(resolve(controllersDir, file));
          const route = routeMod.default || routeMod[`${baseName}Route`];
          const controller = controllerMod.default || controllerMod[`${baseName}Controller`];
          if (route && controller) {
            pairs.push({ moduleName: moduleEntry.name, baseName, route, controller });
          }
        }
      }
      return pairs;
    };

    const unwrapObjectShape = (schema: unknown): Record<string, unknown> => {
      if (!schema || typeof schema !== 'object') return {};
      if ('shape' in schema && schema.shape && typeof schema.shape === 'object') {
        return schema.shape as Record<string, unknown>;
      }
      if ('element' in schema) return unwrapObjectShape((schema as { element: unknown }).element);
      return {};
    };

    it('verifies every deferred create route uses makeController with its matching plan and exposes no owner columns', async () => {
      const pairs = await loadAllModuleRoutePairs();
      const deferredPairs = pairs.filter(
        (pair) => deferredCreateAuthorization(pair.route) !== null,
      );

      expect(deferredPairs.length).toBeGreaterThanOrEqual(45);

      const wiringViolations: string[] = [];
      const ownerColumnLeaks: string[] = [];

      for (const { moduleName, baseName, route, controller } of deferredPairs) {
        const plan = deferredCreateAuthorization(route);
        if (!plan) continue;
        const label = `${moduleName}/${baseName} (${route.operationId ?? plan.model})`;

        if (!hasMakeControllerPlan(controller, plan)) {
          wiringViolations.push(label);
        }

        if (plan.kind === 'submodel') {
          const ownerModule = route.model === Modules.me ? 'user' : route.model;
          if (!isAccessorName(ownerModule)) continue;

          const submodelName = toModelName(plan.model);
          const ownerModelName = toModelName(ownerModule);
          const { relation, axisField } = relationToOwnerOrThrow(submodelName, ownerModelName);

          const forbiddenColumns = new Set<string>();
          if (axisField) {
            const axis = polymorphicAxis(submodelName, axisField);
            forbiddenColumns.add(axis.field);
            if (axis.dualPolymorphismId) forbiddenColumns.add(axis.dualPolymorphismId);
            for (const column of sideKeyColumns(axis)) forbiddenColumns.add(column);
          } else {
            const relationMeta = relationsOfModel(submodelName).find(
              (candidate) => candidate.field === relation,
            );
            for (const column of Object.keys(relationMeta?.foreignKey ?? {})) {
              forbiddenColumns.add(column);
            }
          }

          const inputSchema =
            plan.inputTarget === 'json'
              ? route.request?.body?.content?.['application/json']?.schema
              : route.query;
          const exposedKeys = Object.keys(unwrapObjectShape(inputSchema));
          const leaked = exposedKeys.filter((key) => forbiddenColumns.has(key));
          if (leaked.length > 0) {
            ownerColumnLeaks.push(`${label}: exposes ${leaked.join(', ')}`);
          }
        }
      }

      expect(wiringViolations).toEqual([]);
      expect(ownerColumnLeaks).toEqual([]);
    });
  });
});
