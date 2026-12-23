import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import type {
  Organization,
  OrganizationUser,
  User,
  WebhookSubscription,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganizationUser,
  createWebhookSubscription,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { organizationRouter } from '#/modules/organization';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody, post } from '#tests/utils/request';

describe('organization/webhookSubscriptions', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let orgUser: OrganizationUser;

  beforeEach(async () => {
    const { entity, context } = await createOrganizationUser({ role: 'member' });
    orgUser = entity;
    user = context.user;
    org = context.organization;

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mount: [(app) => app.route('/api/v1/organization', organizationRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  beforeEach(() => {
    spyOn(globalThis, 'fetch').mockImplementation(
      Object.assign(
        () => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })),
        {
          preconnect: globalThis.fetch.preconnect,
        },
      ),
    );
  });

  afterEach(() => {
    mock.restore();
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('POST /organization/:id/webhookSubscriptions', () => {
    it('creates an org-owned webhook subscription', async () => {
      const seq = nextFactorySequenceNumber();
      const response = await fetch(
        post(`/api/v1/organization/${org.id}/webhookSubscriptions`, {
          resourceModel: 'CustomerRelationship',
          url: `https://example.com/org-webhook-${seq}`,
        }),
      );
      const { data } = await parseSuccessBody<WebhookSubscription>(response);

      expect(response.status).toBe(201);
      expect(data.resourceModel).toBe('CustomerRelationship');
      expect(data.ownerModel).toBe('Organization');
      expect(data.organizationId).toBe(org.id);
      expect(data.isActive).toBe(true);
    });
  });

  describe('GET /organization/:id/webhookSubscriptions', () => {
    it("returns the organization's webhooks and no other organization's", async () => {
      const seq = nextFactorySequenceNumber();
      const { context: other } = await createOrganizationUser();
      for (const [organizationId, name] of [
        [org.id, 'list'],
        [other.organization.id, 'other'],
      ])
        await createWebhookSubscription({
          resourceModel: 'CustomerRelationship',
          ownerModel: 'Organization',
          organizationId,
          url: `https://example.com/${name}-${seq}`,
        });

      const response = await fetch(get(`/api/v1/organization/${org.id}/webhookSubscriptions`));
      const { data } = await parseSuccessBody<WebhookSubscription[]>(response);

      expect(response.status).toBe(200);
      expect(data.map(({ organizationId, url }) => [organizationId, url])).toEqual([
        [org.id, `https://example.com/list-${seq}`],
      ]);
    });
  });
});
