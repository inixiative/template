import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from '@hono/zod-openapi';
import { Operator } from '@inixiative/json-rules';
import * as dbModule from '@template/db';
import {
  db,
  isAccessorName,
  partyKeyColumns,
  polymorphicAxis,
  relationsOfModel,
  relationToOwner,
  toModelName,
} from '@template/db';
import type { User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createIntegration,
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
import { validatePseudoRecordsPermission } from '#/lib/permissions/validatePseudoRecordsPermission';
import { createRoute } from '#/lib/routeTemplates';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { toOpenApi } from '#/lib/routeTemplates/utils';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import { AUTH_PROBE_HEADER, AUTH_PROBE_SECRET } from '#/lib/utils/authProbe';
import { makeController } from '#/lib/utils/makeController';
import { Modules } from '#/modules/modules';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { createKeyedToken } from '#tests/utils/createKeyedToken';
import { createUserJwt } from '#tests/utils/createUserJwt';
import { post } from '#tests/utils/request';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

const CLEAN_MJML = `<mjml><mj-head><mj-preview>Hi</mj-preview></mj-head><mj-body><mj-section><mj-column><mj-text>Hello ${tokenGuardedByPresenceCheck('recipient.name', 'there')}</mj-text><mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>`;

const jwtHeaders = async (user: User): Promise<Record<string, string>> => ({
  authorization: (await createUserJwt(user)).authorization,
});

describe('deferred create authorization', () => {
  describe('field-scoped entitlements and tenant rules on create, preview, and readLens', () => {
    it('evaluates a slug-prefix create entitlement on EmailTemplate create, preview, and GET readLens', async () => {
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

      const matchingCreate = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `campaign-welcome-${seq}`,
            name: 'Campaign Welcome',
            subject: 'Hello',
            mjml: CLEAN_MJML,
          },
          headers,
        ),
      );
      expect(matchingCreate.status).toBe(201);

      const nonMatchingCreate = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `transactional-welcome-${seq}`,
            name: 'Transactional Welcome',
            subject: 'Hello',
            mjml: CLEAN_MJML,
          },
          headers,
        ),
      );
      expect(nonMatchingCreate.status).toBe(403);

      const matchingPreview = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates/preview`,
          { slug: `campaign-preview-${seq}`, subject: 'Hello', mjml: CLEAN_MJML },
          headers,
        ),
      );
      expect(matchingPreview.status).toBe(200);

      const nonMatchingPreview = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates/preview`,
          { slug: `other-preview-${seq}`, subject: 'Hello', mjml: CLEAN_MJML },
          headers,
        ),
      );
      expect(nonMatchingPreview.status).toBe(403);

      const matchingLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/readLens?slug=campaign-lens-${seq}`,
        { headers },
      );
      expect(matchingLens.status).toBe(200);

      const nonMatchingLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/readLens?slug=other-lens-${seq}`,
        { headers },
      );
      expect(nonMatchingLens.status).toBe(403);
    });

    it('evaluates a slug-prefix tenantPermissionRules create rule on EmailTemplate create and readLens', async () => {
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

      const matching = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `campaign-tenant-${seq}`,
            name: 'Tenant Campaign',
            subject: 'Hi',
            mjml: CLEAN_MJML,
          },
          viewerHeaders,
        ),
      );
      expect(matching.status).toBe(201);

      const nonMatching = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `system-tenant-${seq}`,
            name: 'Tenant System',
            subject: 'Hi',
            mjml: CLEAN_MJML,
          },
          viewerHeaders,
        ),
      );
      expect(nonMatching.status).toBe(403);

      const outsiderAttempt = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `campaign-outsider-${seq}`,
            name: 'Outsider Campaign',
            subject: 'Hi',
            mjml: CLEAN_MJML,
          },
          outsiderHeaders,
        ),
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
        `/api/v1/space/${spaceResult.entity.id}/emailTemplate/readLens?slug=campaign-space-${seq}`,
        { headers: viewerHeaders },
      );
      expect(spaceLensAllowed.status).toBe(200);

      const spaceLensDenied = await app.request(
        `/api/v1/space/${spaceResult.entity.id}/emailTemplate/readLens?slug=other-space-${seq}`,
        { headers: viewerHeaders },
      );
      expect(spaceLensDenied.status).toBe(403);
    });

    it('applies the Zod default locale ("en") before checking create rules on create, preview, and readLens', async () => {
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
            toEntitlementInput({
              resource: 'db:EmailComponent',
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

      const omittedLocaleCreate = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `default-locale-${seq}`,
            name: 'English Default',
            subject: 'Hi',
            mjml: CLEAN_MJML,
          },
          headers,
        ),
      );
      expect(omittedLocaleCreate.status).toBe(201);

      const frenchCreate = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates`,
          {
            slug: `french-locale-${seq}`,
            locale: 'fr',
            name: 'French',
            subject: 'Bonjour',
            mjml: CLEAN_MJML,
          },
          headers,
        ),
      );
      expect(frenchCreate.status).toBe(403);

      const omittedLocaleComponentCreate = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailComponents`,
          {
            slug: `default-component-${seq}`,
            mjml: '<mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section>',
          },
          headers,
        ),
      );
      expect(omittedLocaleComponentCreate.status).toBe(201);

      const frenchComponentCreate = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailComponents`,
          {
            slug: `french-component-${seq}`,
            locale: 'fr',
            mjml: '<mj-section><mj-column><mj-text>Bonjour</mj-text></mj-column></mj-section>',
          },
          headers,
        ),
      );
      expect(frenchComponentCreate.status).toBe(403);

      const omittedLocalePreview = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates/preview`,
          { slug: `default-locale-preview-${seq}`, subject: 'Hi', mjml: CLEAN_MJML },
          headers,
        ),
      );
      expect(omittedLocalePreview.status).toBe(200);

      const frenchPreview = await app.request(
        post(
          `/api/v1/organization/${org.id}/emailTemplates/preview`,
          { slug: `french-preview-${seq}`, locale: 'fr', subject: 'Bonjour', mjml: CLEAN_MJML },
          headers,
        ),
      );
      expect(frenchPreview.status).toBe(403);

      const omittedLocaleLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/readLens?slug=default-locale-lens-${seq}`,
        { headers },
      );
      expect(omittedLocaleLens.status).toBe(200);

      const frenchLens = await app.request(
        `/api/v1/organization/${org.id}/emailTemplate/readLens?slug=french-lens-${seq}&locale=fr`,
        { headers },
      );
      expect(frenchLens.status).toBe(403);
    });

    it('denies create under a null-check rule when the body supplies a non-null value', async () => {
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

      const withNullLabel = await app.request(
        post(
          `/api/v1/organization/${org.id}/contacts`,
          {
            type: 'linkedin',
            value: { url: `https://linkedin.com/in/null-label-${seq}` },
            label: null,
          },
          headers,
        ),
      );
      expect(withNullLabel.status).toBe(201);

      const withNonNullLabel = await app.request(
        post(
          `/api/v1/organization/${org.id}/contacts`,
          {
            type: 'linkedin',
            value: { url: `https://linkedin.com/in/nonnull-label-${seq}` },
            label: 'vip',
          },
          headers,
        ),
      );
      expect(withNonNullLabel.status).toBe(403);
    });

    it('enforces the role ceiling on integration token create', async () => {
      const { entity: org } = await createOrganization();
      const { context: adminContext } = await createOrganizationUser(
        { role: 'admin' },
        { organization: org },
      );
      const { entity: integration } = await createIntegration(
        { ownerModel: 'Organization', role: 'admin' },
        { organization: org },
      );
      const headers = await jwtHeaders(adminContext.user);

      const allowed = await app.request(
        post(
          `/api/v1/integration/${integration.id}/tokens`,
          { name: 'Admin Integration Token', role: 'admin' },
          headers,
        ),
      );
      expect(allowed.status).toBe(201);

      const escalated = await app.request(
        post(
          `/api/v1/integration/${integration.id}/tokens`,
          { name: 'Owner Integration Token', role: 'owner' },
          headers,
        ),
      );
      expect(escalated.status).toBe(403);
    });

    it('injects integration ancestor owner keys on both create and list pseudo records so rules on organizationId agree', async () => {
      const { entity: org } = await createOrganization();
      const { entity: otherOrg } = await createOrganization();
      const { entity: integration } = await createIntegration(
        { ownerModel: 'Organization', role: 'admin' },
        { organization: org },
      );
      const { context: matchingViewer } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:Token',
              anchor: { resource: 'db:Integration', id: integration.id, path: 'integration' },
              where: { field: 'organizationId', operator: Operator.equals, value: org.id },
              actions: { read: true, create: true },
            }),
          ],
        },
        { organization: org },
      );
      const { context: nonMatchingViewer } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:Token',
              anchor: { resource: 'db:Integration', id: integration.id, path: 'integration' },
              where: { field: 'organizationId', operator: Operator.equals, value: otherOrg.id },
              actions: { read: true, create: true },
            }),
          ],
        },
        { organization: org },
      );
      const matchingHeaders = await jwtHeaders(matchingViewer.user);
      const nonMatchingHeaders = await jwtHeaders(nonMatchingViewer.user);

      const created = await app.request(
        post(
          `/api/v1/integration/${integration.id}/tokens`,
          { name: 'Ancestor Owner Key Token' },
          matchingHeaders,
        ),
      );
      expect(created.status).toBe(201);

      const listed = await app.request(`/api/v1/integration/${integration.id}/tokens`, {
        headers: matchingHeaders,
      });
      expect(listed.status).toBe(200);
      const listedBody = (await listed.json()) as { data: { name: string }[] };
      expect(listedBody.data.map((token) => token.name)).toContain('Ancestor Owner Key Token');

      expect(
        (
          await app.request(
            post(
              `/api/v1/integration/${integration.id}/tokens`,
              { name: 'Wrong Org Token' },
              nonMatchingHeaders,
            ),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await app.request(`/api/v1/integration/${integration.id}/tokens`, {
            headers: nonMatchingHeaders,
          })
        ).status,
      ).toBe(403);
    });

    it('injects ancestor owner keys across every axis via validatePseudoRecordsPermission using loaded and cached ancestors', async () => {
      const { entity: sourceOrg } = await createOrganization();
      const { entity: targetOrg } = await createOrganization();
      const { entity: otherTargetOrg } = await createOrganization();
      const { entity: sourceIntegration } = await createIntegration(
        { ownerModel: 'Organization', role: 'admin' },
        { organization: sourceOrg },
      );
      const { entity: targetIntegration } = await createIntegration(
        { ownerModel: 'Organization', role: 'admin' },
        { organization: targetOrg },
      );
      const { entity: otherTargetIntegration } = await createIntegration(
        { ownerModel: 'Organization', role: 'admin' },
        { organization: otherTargetOrg },
      );
      const { entity: sourceAdmin, context: sourceContext } = await createOrganizationUser(
        { role: 'admin' },
        { organization: sourceOrg },
      );
      const { entity: targetAdmin, context: targetContext } = await createOrganizationUser(
        { role: 'admin' },
        { organization: targetOrg },
      );

      let inputAfterValidate: Record<string, unknown> | null = null;
      const mountCheck: MountFn = (testApp) =>
        testApp.post('/test/multi-axis', async (c) => {
          const body = await c.req.json<{
            targetIntegrationId: string;
            forgedTargetOrganizationId?: string;
          }>();
          c.set('resource', sourceIntegration);
          c.set('resourceType', 'integration');
          const pseudoRecord: Record<string, unknown> = {
            id: '',
            sourceModel: 'Integration',
            sourceIntegrationId: sourceIntegration.id,
            targetModel: 'Integration',
            targetIntegrationId: body.targetIntegrationId,
            ...(body.forgedTargetOrganizationId
              ? { targetOrganizationId: body.forgedTargetOrganizationId }
              : {}),
          };
          await validatePseudoRecordsPermission(c, 'inquiry', [pseudoRecord], 'read');
          inputAfterValidate = pseudoRecord;
          return c.json({ ok: true });
        });

      const sourceApp = createTestApp({
        mockUser: sourceContext.user,
        mockOrganizationUsers: [sourceAdmin],
        mount: [mountCheck],
      });
      const targetApp = createTestApp({
        mockUser: targetContext.user,
        mockOrganizationUsers: [targetAdmin],
        mount: [mountCheck],
      });

      const cachedFetchSpy = spyOn(dbModule, 'fetchCachedRecordWithTargetEntitlements');
      try {
        expect(
          (
            await sourceApp.fetch(
              post('/test/multi-axis', { targetIntegrationId: otherTargetIntegration.id }),
            )
          ).status,
        ).toBe(200);
        expect(inputAfterValidate).not.toHaveProperty('sourceOrganizationId');
        expect(cachedFetchSpy.mock.calls).toEqual([['integration', otherTargetIntegration.id]]);

        cachedFetchSpy.mockClear();
        expect(
          (
            await targetApp.fetch(
              post('/test/multi-axis', { targetIntegrationId: targetIntegration.id }),
            )
          ).status,
        ).toBe(200);
        expect(cachedFetchSpy.mock.calls).toEqual([['integration', targetIntegration.id]]);

        cachedFetchSpy.mockClear();
        expect(
          (
            await targetApp.fetch(
              post('/test/multi-axis', {
                targetIntegrationId: otherTargetIntegration.id,
                forgedTargetOrganizationId: targetOrg.id,
              }),
            )
          ).status,
        ).toBe(403);
        expect(cachedFetchSpy.mock.calls).toEqual([['integration', otherTargetIntegration.id]]);
      } finally {
        cachedFetchSpy.mockRestore();
      }
    });
  });

  describe('many: true create-many authorization', () => {
    it('rejects the entire create-many request before running the handler when any item fails create authorization', async () => {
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
      const createManyRoute = createRoute({
        model: Modules.organization,
        submodel: Modules.contact,
        submodelPermission: 'create',
        many: true,
        bodySchema: z.object({ label: z.string() }),
        responseSchema: z.object({ label: z.string() }),
      });
      const createManyController = makeController(createManyRoute, (c, respond) => {
        handlerRuns += 1;
        return respond.created(c.req.valid('json'));
      });

      const { fetch } = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [member],
        mount: [
          (testApp) =>
            testApp
              .basePath('/api/v1/organization')
              .openapi(toOpenApi(createManyRoute), createManyController),
        ],
      });

      const mixed = await fetch(
        post(`/api/v1/organization/${org.id}/contacts`, [
          { label: 'support-1' },
          { label: 'sales-2' },
        ]),
      );
      expect(mixed.status).toBe(403);
      expect(handlerRuns).toBe(0);

      const allAllowed = await fetch(
        post(`/api/v1/organization/${org.id}/contacts`, [
          { label: 'support-1' },
          { label: 'support-2' },
        ]),
      );
      expect(allAllowed.status).toBe(201);
      expect(handlerRuns).toBe(1);
    });
  });

  describe('security invariants against smuggled body fields and probes', () => {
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
              .openapi(toOpenApi(passthroughRoute), passthroughController),
        ],
      });

      const smuggledRules = await fetch(
        post(`/api/v1/organization/${org.id}/contacts`, {
          label: 'pwn',
          permissionRules: { create: true },
        }),
      );
      expect(smuggledRules.status).toBe(403);
      expect(handlerRuns).toBe(0);

      const smuggledOwner = await fetch(
        post(`/api/v1/organization/${org.id}/contacts`, {
          label: 'pwn',
          ownerModel: 'User',
          userId: outsider.id,
          user: { id: outsider.id },
        }),
      );
      expect(smuggledOwner.status).toBe(403);
      expect(handlerRuns).toBe(0);
    });

    it('rejects anonymous callers with 401 before body or query parsing on deferred create routes', async () => {
      const { entity: org } = await createOrganization();

      expect((await app.request(post('/api/v1/organization', {}))).status).toBe(401);
      expect((await app.request(post(`/api/v1/organization/${org.id}/contacts`, {}))).status).toBe(
        401,
      );
      expect((await app.request(post(`/api/v1/organization/${org.id}/tokens`, {}))).status).toBe(
        401,
      );
      expect(
        (await app.request(`/api/v1/organization/${org.id}/emailTemplate/readLens`)).status,
      ).toBe(401);
    });

    it('authorizes WS isAuthProbe requests on deferred create routes without running the handler', async () => {
      const { entity: org } = await createOrganization();
      const { context: ownerContext } = await createOrganizationUser(
        { role: 'owner' },
        { organization: org },
      );
      const { context: viewerContext } = await createOrganizationUser(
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
      const ownerProbeHeaders = {
        ...(await jwtHeaders(ownerContext.user)),
        [AUTH_PROBE_HEADER]: AUTH_PROBE_SECRET,
      };
      const viewerProbeHeaders = {
        ...(await jwtHeaders(viewerContext.user)),
        [AUTH_PROBE_HEADER]: AUTH_PROBE_SECRET,
      };
      const seq = nextFactorySequenceNumber();

      expect(
        (
          await app.request(
            post(
              `/api/v1/organization/${org.id}/contacts`,
              { type: 'linkedin', value: { url: `https://linkedin.com/in/probe-deny-${seq}` } },
              viewerProbeHeaders,
            ),
          )
        ).status,
      ).toBe(403);

      expect(
        (
          await app.request(`/api/v1/organization/${org.id}/emailTemplate/readLens?slug=other`, {
            headers: viewerProbeHeaders,
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await app.request(`/api/v1/organization/${org.id}/contacts`, {
            method: 'POST',
            headers: ownerProbeHeaders,
          })
        ).status,
      ).toBe(422);

      expect(
        (
          await app.request(
            `/api/v1/organization/${org.id}/emailTemplate/readLens?slug=campaign-a`,
            {
              headers: viewerProbeHeaders,
            },
          )
        ).status,
      ).toBe(204);

      const beforeCount = await db.contact.count({ where: { organizationId: org.id } });
      expect(
        (
          await app.request(
            post(
              `/api/v1/organization/${org.id}/contacts`,
              { type: 'linkedin', value: { url: `https://linkedin.com/in/probe-ok-${seq}` } },
              ownerProbeHeaders,
            ),
          )
        ).status,
      ).toBe(204);
      expect(await db.contact.count({ where: { organizationId: org.id } })).toBe(beforeCount);

      expect(
        (
          await app.request(`/api/v1/organization/${org.id}/contacts`, {
            headers: ownerProbeHeaders,
          })
        ).status,
      ).toBe(204);
    });
  });

  describe('top-level POST /api/v1/organization (permission: create)', () => {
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

      const byJwt = await app.request(
        post(
          '/api/v1/organization',
          { name: `JWT Org ${seq}`, slug: `jwt-org-${seq}` },
          await jwtHeaders(user),
        ),
      );
      expect(byJwt.status).toBe(201);

      const byUserToken = await app.request(
        post(
          '/api/v1/organization',
          { name: `Token Org ${seq}`, slug: `token-org-${seq}` },
          { authorization: `Bearer ${userToken.rawKey}` },
        ),
      );
      expect(byUserToken.status).toBe(201);

      const byOrgToken = await app.request(
        post(
          '/api/v1/organization',
          { name: `Org Token Org ${seq}`, slug: `org-token-org-${seq}` },
          { authorization: `Bearer ${orgToken.rawKey}` },
        ),
      );
      expect(byOrgToken.status).toBe(403);

      const anonymous = await app.request(
        post('/api/v1/organization', { name: `Anon Org ${seq}`, slug: `anon-org-${seq}` }),
      );
      expect(anonymous.status).toBe(401);
    });
  });

  describe('schema invariants across every deferred create route', () => {
    const modulesRoot = resolve(import.meta.dirname, '../../modules');

    it('pins @hono/zod-openapi execution order: route.middleware runs before Zod parses json', async () => {
      const order: string[] = [];
      const probeRoute = createRoute({
        model: Modules.organization,
        public: true,
        middleware: [
          async (c, next) => {
            order.push(
              `middleware:${JSON.stringify((c.req as { valid: (t: 'json') => unknown }).valid('json'))}`,
            );
            await next();
          },
        ],
        bodySchema: z.object({
          name: z.string().transform((value) => {
            order.push('zod');
            return value;
          }),
        }),
        responseSchema: z.object({ name: z.string() }),
      });
      const probeController = makeController(probeRoute, (c, respond) => {
        order.push(`controller:${JSON.stringify(c.req.valid('json'))}`);
        return respond.created(c.req.valid('json'));
      });

      const { fetch } = createTestApp({
        mount: [
          (testApp) => testApp.basePath('/probe').openapi(toOpenApi(probeRoute), probeController),
        ],
      });
      const response = await fetch(post('/probe', { name: 'alpha' }));
      expect(response.status).toBe(201);
      expect(order).toEqual(['middleware:undefined', 'zod', 'controller:{"name":"alpha"}']);
    });

    const unwrapObjectShape = (schema: unknown): Record<string, unknown> => {
      if (!schema || typeof schema !== 'object') return {};
      if ('shape' in schema && schema.shape && typeof schema.shape === 'object') {
        return schema.shape as Record<string, unknown>;
      }
      if ('element' in schema) return unwrapObjectShape((schema as { element: unknown }).element);
      return {};
    };

    it('verifies every deferred create route exposes no owner columns in its validated input schema', async () => {
      const deferredRoutes: {
        moduleName: string;
        baseName: string;
        route: RouteArgs & {
          operationId?: string;
          request?: {
            body?: { content?: { 'application/json'?: { schema?: unknown } } };
            query?: unknown;
          };
        };
      }[] = [];

      for (const moduleEntry of readdirSync(modulesRoot, { withFileTypes: true })) {
        if (!moduleEntry.isDirectory()) continue;
        const routesDir = resolve(modulesRoot, moduleEntry.name, 'routes');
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
          const route = routeMod[`${baseName}Route`];
          if (route && deferredCreateAuthorization(route)) {
            deferredRoutes.push({ moduleName: moduleEntry.name, baseName, route });
          }
        }
      }

      expect(deferredRoutes.length).toBeGreaterThanOrEqual(50);

      const ownerColumnLeaks: string[] = [];

      for (const { moduleName, baseName, route } of deferredRoutes) {
        const deferredAuthorization = deferredCreateAuthorization(route);
        if (!deferredAuthorization?.isSubmodel) continue;

        const ownerModule = route.model === Modules.me ? 'user' : route.model;
        if (!isAccessorName(ownerModule)) continue;

        const submodelName = toModelName(deferredAuthorization.model);
        const ownerModelName = toModelName(ownerModule);
        const { relation, axisField } = relationToOwner(submodelName, ownerModelName);

        const forbiddenColumns = new Set<string>();
        if (axisField) {
          const axis = polymorphicAxis(submodelName, axisField);
          forbiddenColumns.add(axis.field);
          if (axis.dualPolymorphismId) forbiddenColumns.add(axis.dualPolymorphismId);
          for (const column of partyKeyColumns(axis)) forbiddenColumns.add(column);
        } else {
          const relationMeta = relationsOfModel(submodelName).find(
            (candidate) => candidate.field === relation,
          );
          for (const column of Object.values(relationMeta?.foreignKey ?? {})) {
            forbiddenColumns.add(column);
          }
        }

        expect(forbiddenColumns.size).toBeGreaterThan(0);
        expect(forbiddenColumns.has('id')).toBe(false);

        const inputSchema =
          deferredAuthorization.inputTarget === 'json'
            ? route.request?.body?.content?.['application/json']?.schema
            : route.query;
        const exposedKeys = Object.keys(unwrapObjectShape(inputSchema));
        const leaked = exposedKeys.filter((key) => forbiddenColumns.has(key));
        if (leaked.length > 0) {
          ownerColumnLeaks.push(
            `${moduleName}/${baseName} (${route.operationId ?? deferredAuthorization.model}): exposes ${leaked.join(', ')}`,
          );
        }
      }

      expect(ownerColumnLeaks).toEqual([]);
    });
  });
});
