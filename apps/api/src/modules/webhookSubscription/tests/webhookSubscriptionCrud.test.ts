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
  createUser,
  createWebhookSubscription,
} from '@template/db/test';
import { webhookSubscriptionRouter } from '#/modules/webhookSubscription';
import { createTestApp } from '#tests/createTestApp';
import { del, get, parseErrorBody, parseSuccessBody, patch } from '#tests/utils/request';

describe('WebhookSubscription CRUD', () => {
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
      mount: [(app) => app.route('/api/v1/webhookSubscription', webhookSubscriptionRouter)],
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

  describe('GET /webhookSubscription/:id', () => {
    it('reads own user webhook', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: user.id,
      });

      const response = await fetch(get(`/api/v1/webhookSubscription/${sub.id}`));
      const { data } = await parseSuccessBody<WebhookSubscription>(response);

      expect(response.status).toBe(200);
      expect(data.id).toBe(sub.id);
    });

    it('reads org webhook as member', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'Organization',
        organizationId: org.id,
      });
      const { entity: member, context } = await createOrganizationUser(
        { role: 'member' },
        { organization: org },
      );
      const memberApp = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [member],
        mount: [(app) => app.route('/api/v1/webhookSubscription', webhookSubscriptionRouter)],
      });

      const response = await memberApp.fetch(get(`/api/v1/webhookSubscription/${sub.id}`));
      expect(response.status).toBe(200);
    });

    it('rejects reading other user webhook', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: otherUser.id,
      });

      const response = await fetch(get(`/api/v1/webhookSubscription/${sub.id}`));
      expect(response.status).toBe(403);
    });
  });

  describe('PATCH /webhookSubscription/:id', () => {
    it('updates own user webhook', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: user.id,
        isActive: true,
      });

      const response = await fetch(
        patch(`/api/v1/webhookSubscription/${sub.id}`, { isActive: false }),
      );
      const { data } = await parseSuccessBody<WebhookSubscription>(response);

      expect(response.status).toBe(200);
      expect(data.isActive).toBe(false);
    });

    it('reactivates webhook by default on update', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: user.id,
        isActive: false,
      });

      const response = await fetch(
        patch(`/api/v1/webhookSubscription/${sub.id}`, { url: 'https://new-url.com/webhook' }),
      );
      const { data } = await parseSuccessBody<WebhookSubscription>(response);

      expect(response.status).toBe(200);
      expect(data.isActive).toBe(true);
      expect(data.url).toBe('https://new-url.com/webhook');
    });

    it('rejects a private/internal URL (SSRF guard)', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: user.id,
        isActive: true,
      });

      const response = await fetch(
        patch(`/api/v1/webhookSubscription/${sub.id}`, { url: 'https://10.0.0.1/hook' }),
      );
      const { message } = await parseErrorBody(response);

      expect(response.status).toBe(422);
      expect(message).toBe('Webhook URL must not target a private or internal address');
    });

    it('keeps inactive when explicitly set', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: user.id,
        isActive: false,
      });

      const response = await fetch(
        patch(`/api/v1/webhookSubscription/${sub.id}`, { isActive: false }),
      );
      const { data } = await parseSuccessBody<WebhookSubscription>(response);

      expect(response.status).toBe(200);
      expect(data.isActive).toBe(false);
    });

    it('rejects updating other user webhook', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: otherUser.id,
      });

      const response = await fetch(
        patch(`/api/v1/webhookSubscription/${sub.id}`, { isActive: false }),
      );
      expect(response.status).toBe(403);
    });
  });

  describe('DELETE /webhookSubscription/:id', () => {
    it('deletes own user webhook', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: user.id,
      });

      const response = await fetch(del(`/api/v1/webhookSubscription/${sub.id}`));
      expect(response.status).toBe(204);

      const deleted = await db.webhookSubscription.findUnique({ where: { id: sub.id } });
      expect(deleted).toBeNull();
    });

    it('deletes org webhook as admin', async () => {
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'Organization',
        organizationId: org.id,
      });

      const response = await fetch(del(`/api/v1/webhookSubscription/${sub.id}`));
      expect(response.status).toBe(204);
    });

    it('rejects deleting other user webhook', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: sub } = await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'User',
        userId: otherUser.id,
      });

      const response = await fetch(del(`/api/v1/webhookSubscription/${sub.id}`));
      expect(response.status).toBe(403);
    });
  });
});
