import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import type { User, WebhookSubscription } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createOrganizationUser,
  createUser,
  createWebhookSubscription,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { meRouter } from '#/modules/me';
import { createTestApp } from '#tests/createTestApp';
import { get, parseErrorBody, parseSuccessBody, post } from '#tests/utils/request';

describe('me/webhookSubscriptions', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;

  beforeEach(async () => {
    const { entity } = await createUser();
    user = entity;

    const harness = createTestApp({
      mockUser: user,
      mount: [(app) => app.route('/api/v1/me', meRouter)],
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

  describe('POST /me/webhookSubscriptions', () => {
    it('creates a user-owned webhook subscription', async () => {
      const seq = nextFactorySequenceNumber();
      const response = await fetch(
        post('/api/v1/me/webhookSubscriptions', {
          resourceModel: 'CustomerRelationship',
          url: `https://example.com/webhook-${seq}`,
        }),
      );
      const { data } = await parseSuccessBody<WebhookSubscription>(response);

      expect(response.status).toBe(201);
      expect(data.resourceModel).toBe('CustomerRelationship');
      expect(data.ownerModel).toBe('User');
      expect(data.userId).toBe(user.id);
      expect(data.isActive).toBe(true);
    });

    it('rejects duplicate url for same model', async () => {
      const seq = nextFactorySequenceNumber();
      const url = `https://example.com/duplicate-${seq}`;
      await fetch(
        post('/api/v1/me/webhookSubscriptions', { resourceModel: 'CustomerRelationship', url }),
      );

      const response = await fetch(
        post('/api/v1/me/webhookSubscriptions', { resourceModel: 'CustomerRelationship', url }),
      );
      expect(response.status).toBe(409);
    });

    it('refuses a url the public URL policy refuses, and stores nothing', async () => {
      const response = await fetch(
        post('/api/v1/me/webhookSubscriptions', {
          resourceModel: 'CustomerRelationship',
          url: 'https://169.254.169.254/hook',
        }),
      );
      const { message } = await parseErrorBody(response);

      expect(response.status).toBe(422);
      expect(message).toBe('Webhook URL must not target a private or internal address');
      expect(await db.webhookSubscription.count({ where: { userId: user.id } })).toBe(0);
    });
  });

  describe('GET /me/webhookSubscriptions', () => {
    it("returns the user's webhooks and nobody else's", async () => {
      const seq = nextFactorySequenceNumber();
      const { entity: otherUser } = await createUser();
      for (const [userId, name] of [
        [user.id, 'list'],
        [otherUser.id, 'other'],
      ])
        await createWebhookSubscription({
          resourceModel: 'CustomerRelationship',
          ownerModel: 'User',
          userId,
          url: `https://example.com/${name}-${seq}`,
        });

      const response = await fetch(get('/api/v1/me/webhookSubscriptions'));
      const { data } = await parseSuccessBody<WebhookSubscription[]>(response);

      expect(response.status).toBe(200);
      expect(data.map(({ userId, url }) => [userId, url])).toEqual([
        [user.id, `https://example.com/list-${seq}`],
      ]);
    });

    it('excludes webhooks of an organization the user belongs to', async () => {
      const { entity: member } = await createOrganizationUser({ role: 'owner' }, { user });
      await createWebhookSubscription({
        resourceModel: 'CustomerRelationship',
        ownerModel: 'Organization',
        organizationId: member.organizationId,
      });

      const response = await fetch(get('/api/v1/me/webhookSubscriptions'));
      const { data } = await parseSuccessBody<WebhookSubscription[]>(response);

      expect(response.status).toBe(200);
      expect(data).toEqual([]);
    });
  });
});
