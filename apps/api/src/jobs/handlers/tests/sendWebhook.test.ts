import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import type { User } from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createCustomerRelationship,
  createIntegration,
  createIntegrationRecord,
  createUser,
  createWebhookEvent,
  createWebhookSubscription,
} from '@template/db/test';
import { setEnvOverride } from '@template/shared/utils';
import { sendWebhook } from '#/jobs/handlers/sendWebhook';
import { createTestApp } from '#tests/createTestApp';
import { makeTestWorker } from '#tests/makeTestWorker';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const receivedWebhooks: Array<{ url: string; body: unknown; headers: Record<string, string> }> = [];

// Event time is stamped once at the hook and carried through the job; tests pass it explicitly.
const eventTimestamp = new Date().toISOString();

describe('sendWebhook handler', () => {
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let testCounter = 0;

  const WEBHOOK_HOST = 'test-webhook.example';
  const WEBHOOK_ADDRESS = '93.184.216.34';
  const uniqueWebhookUrl = (suffix = '') => `https://${WEBHOOK_HOST}/${++testCounter}${suffix}`;
  const resolveWebhookHostTo = (address: string) =>
    spyOn(dns, 'lookup').mockImplementation((async () => [
      { address, family: 4 },
    ]) as unknown as typeof dns.lookup);
  const worker = makeTestWorker();

  beforeEach(async () => {
    const { entity } = await createUser();
    user = entity;

    const harness = createTestApp({ mockUser: user });
    db = harness.db;
  });

  beforeEach(() => {
    setEnvOverride('WEBHOOK_SIGNING_PRIVATE_KEY', privateKey);
    receivedWebhooks.length = 0;
    resolveWebhookHostTo(WEBHOOK_ADDRESS);
    spyOn(globalThis, 'fetch').mockImplementation(((url: string, init?: RequestInit) => {
      const headers = Object.fromEntries(new Headers(init?.headers));
      receivedWebhooks.push({
        url,
        body: init?.body ? JSON.parse(init.body as string) : null,
        headers,
      });
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    }) as typeof fetch);
  });

  afterEach(() => {
    mock.restore();
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('successful delivery', () => {
    it('delivers webhook and creates success event', async () => {
      const testUrl = uniqueWebhookUrl();
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id, name: user.name },
        timestamp: eventTimestamp,
      });

      const event = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(event).not.toBeNull();
      expect(event?.status).toBe('success');
      expect(event?.action).toBe('create');
      expect(event?.error).toBeNull();

      expect(receivedWebhooks.length).toBe(1);
      // why: the request goes to the address that was checked, under the subscription's hostname.
      expect(receivedWebhooks[0].url).toBe(testUrl.replace(WEBHOOK_HOST, WEBHOOK_ADDRESS));
      expect(receivedWebhooks[0].headers.host).toBe(WEBHOOK_HOST);
      // timestamp is carried through from the hook unchanged (passthrough, not re-stamped)
      expect(receivedWebhooks[0].body).toEqual({
        model: 'CustomerRelationship',
        action: 'create',
        payload: { id: user.id, name: user.name },
        timestamp: eventTimestamp,
      });

      expect(receivedWebhooks[0].headers['x-webhook-signature']).toBeDefined();
    });

    it('signature can be verified with public key', async () => {
      const testUrl = uniqueWebhookUrl();
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'update',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const received = receivedWebhooks[0];
      const signature = received.headers['x-webhook-signature'];
      const bodyJson = JSON.stringify(received.body);

      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(bodyJson);
      verifier.end();

      const isValid = verifier.verify(publicKey, signature, 'base64');
      expect(isValid).toBe(true);
    });
  });

  describe('failed delivery', () => {
    it('creates error event on HTTP error response', async () => {
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(
          () =>
            Promise.resolve(
              new Response('Server Error', { status: 500, statusText: 'Internal Server Error' }),
            ),
          { preconnect: fetch.preconnect },
        ),
      );

      const testUrl = uniqueWebhookUrl('/error');
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const event = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(event).not.toBeNull();
      expect(event?.status).toBe('unreachable');
      expect(event?.error).toContain('500');
    });

    it('blocks a redirect instead of following it (SSRF)', async () => {
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(
          () => Promise.resolve(new Response('', { status: 302, statusText: 'Found' })),
          {
            preconnect: fetch.preconnect,
          },
        ),
      );

      const testUrl = uniqueWebhookUrl('/redirect');
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const event = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(event).not.toBeNull();
      expect(event?.status).toBe('error');
      expect(event?.error).toContain('Blocked redirect');
    });

    it('sends nothing to a hostname that resolves to a private address', async () => {
      resolveWebhookHostTo('10.0.0.5');
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: uniqueWebhookUrl('/private'),
        resourceModel: 'CustomerRelationship',
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const event = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(event?.status).toBe('unreachable');
      expect(event?.error).toBe('Webhook URL must not resolve to a private or internal address');
      expect(receivedWebhooks.length).toBe(0);
    });

    it('creates error event on network failure', async () => {
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('Connection refused')), {
          preconnect: fetch.preconnect,
        }),
      );

      const testUrl = uniqueWebhookUrl('/unreachable');
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const event = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(event).not.toBeNull();
      expect(event?.status).toBe('unreachable');
      expect(event?.error).toContain('Connection refused');
    });

    it('skips inactive subscription', async () => {
      const testUrl = uniqueWebhookUrl('/inactive');
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
        isActive: false,
      });

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const event = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(event).toBeNull();
      expect(receivedWebhooks.length).toBe(0);
    });

    it('skips non-existent subscription', async () => {
      await sendWebhook(worker, {
        subscriptionId: 'non-existent-id',
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      expect(receivedWebhooks.length).toBe(0);
    });
  });

  describe('retries', () => {
    const attempt = (attemptNumber: number, attempts = 3) =>
      makeTestWorker({ attemptsMade: attemptNumber - 1, opts: { attempts } });

    const respondWith = (status: number, statusText = '') =>
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(new Response(statusText, { status, statusText })), {
          preconnect: fetch.preconnect,
        }),
      );

    const refuseConnection = () =>
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('Connection refused')), {
          preconnect: fetch.preconnect,
        }),
      );

    const createSubscription = async () => {
      const { entity: sub } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: uniqueWebhookUrl('/retries'),
        resourceModel: 'CustomerRelationship',
      });
      return sub;
    };

    const deliver = (ctx: ReturnType<typeof makeTestWorker>, subscriptionId: string) =>
      sendWebhook(ctx, {
        subscriptionId,
        action: 'update',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

    const eventsOf = (subscriptionId: string) =>
      db.webhookEvent.findMany({
        where: { webhookSubscriptionId: subscriptionId },
        orderBy: { id: 'asc' },
      });

    const isActive = async (subscriptionId: string) =>
      (await db.webhookSubscription.findUnique({ where: { id: subscriptionId } }))?.isActive;

    it.each([
      [503, 'Service Unavailable'],
      [500, 'Internal Server Error'],
      [404, 'Not Found'],
      [429, 'Too Many Requests'],
    ])('throws on HTTP %d before the last attempt, so the job retries, and records the attempt as retrying', async (status, statusText) => {
      respondWith(status, statusText);
      const sub = await createSubscription();

      await expect(deliver(attempt(1), sub.id)).rejects.toThrow('retrying');

      const events = await eventsOf(sub.id);
      expect(events.map((event) => [event.status, event.httpStatus])).toEqual([
        ['retrying', status],
      ]);
      expect(events[0]?.error).toBe(`HTTP ${status}: ${statusText}`);
    });

    it('throws on a network failure before the last attempt', async () => {
      refuseConnection();
      const sub = await createSubscription();

      await expect(deliver(attempt(2), sub.id)).rejects.toThrow('Connection refused');

      const events = await eventsOf(sub.id);
      expect(events.map((event) => [event.status, event.httpStatus])).toEqual([['retrying', null]]);
    });

    it('records the final outcome on the last attempt: unreachable, and the job completes', async () => {
      respondWith(503, 'Service Unavailable');
      const sub = await createSubscription();

      await deliver(attempt(3), sub.id);

      expect((await eventsOf(sub.id)).map((event) => event.status)).toEqual(['unreachable']);
    });

    it.each([
      [400, 'Bad Request'],
      [422, 'Unprocessable Entity'],
      [401, 'Unauthorized'],
      [302, 'Found'],
    ])('does not retry HTTP %d: the first attempt records the final outcome as an error', async (status, statusText) => {
      respondWith(status, statusText);
      const sub = await createSubscription();

      await deliver(attempt(1), sub.id);

      const events = await eventsOf(sub.id);
      expect(events.map((event) => [event.status, event.httpStatus])).toEqual([['error', status]]);
      expect(receivedWebhooks.length).toBe(0);
    });

    it('delivers on a retry after a failed attempt', async () => {
      const sub = await createSubscription();
      respondWith(503, 'Service Unavailable');
      await expect(deliver(attempt(1), sub.id)).rejects.toThrow('retrying');
      respondWith(200, 'OK');

      await deliver(attempt(2), sub.id);

      expect((await eventsOf(sub.id)).map((event) => event.status)).toEqual([
        'retrying',
        'success',
      ]);
      expect(await isActive(sub.id)).toBe(true);
    });

    it('counts a whole retry cycle as one failure toward the circuit breaker', async () => {
      refuseConnection();
      const sub = await createSubscription();
      const failDelivery = async () => {
        await expect(deliver(attempt(1), sub.id)).rejects.toThrow('retrying');
        await expect(deliver(attempt(2), sub.id)).rejects.toThrow('retrying');
        await deliver(attempt(3), sub.id);
      };

      for (let i = 0; i < 4; i++) await failDelivery();

      expect(await db.webhookEvent.count({ where: { webhookSubscriptionId: sub.id } })).toBe(12);
      expect(await isActive(sub.id)).toBe(true);

      await expect(deliver(attempt(1), sub.id)).rejects.toThrow('retrying');
      await expect(deliver(attempt(2), sub.id)).rejects.toThrow('retrying');
      expect(await isActive(sub.id)).toBe(true);

      await deliver(attempt(3), sub.id);
      expect(await isActive(sub.id)).toBe(false);
    });

    it('never trips the circuit breaker on attempts that will be retried', async () => {
      refuseConnection();
      const sub = await createSubscription();

      for (let i = 0; i < 6; i++) {
        await expect(deliver(attempt(1), sub.id)).rejects.toThrow('retrying');
      }

      expect(await isActive(sub.id)).toBe(true);
    });
  });

  describe('circuit breaker', () => {
    it('disables subscription after 5 consecutive failures', async () => {
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('Connection refused')), {
          preconnect: fetch.preconnect,
        }),
      );

      const testUrl = uniqueWebhookUrl('/circuit-break');
      const { entity: sub, context } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
        isActive: true,
      });

      for (let i = 0; i < 4; i++) {
        await createWebhookEvent(
          {
            status: 'unreachable',
            action: 'create',
            resourceId: user.id,
            error: 'Connection refused',
          },
          context,
        );
      }

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const updated = await db.webhookSubscription.findUnique({ where: { id: sub.id } });
      expect(updated?.isActive).toBe(false);
    });

    it('does not disable if a recent success exists', async () => {
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('Connection refused')), {
          preconnect: fetch.preconnect,
        }),
      );

      const testUrl = uniqueWebhookUrl('/no-circuit-break');
      const { entity: sub, context } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
        isActive: true,
      });

      for (let i = 0; i < 3; i++) {
        await createWebhookEvent(
          {
            status: 'unreachable',
            action: 'create',
            resourceId: user.id,
            error: 'Connection refused',
          },
          context,
        );
      }
      await createWebhookEvent(
        {
          status: 'success',
          action: 'create',
          resourceId: user.id,
        },
        context,
      );

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const updated = await db.webhookSubscription.findUnique({ where: { id: sub.id } });
      expect(updated?.isActive).toBe(true);
    });

    it('does not disable if fewer than 5 total events', async () => {
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('Connection refused')), {
          preconnect: fetch.preconnect,
        }),
      );

      const testUrl = uniqueWebhookUrl('/few-events');
      const { entity: sub, context } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: testUrl,
        resourceModel: 'CustomerRelationship',
        isActive: true,
      });

      for (let i = 0; i < 2; i++) {
        await createWebhookEvent(
          {
            status: 'unreachable',
            action: 'create',
            resourceId: user.id,
            error: 'Connection refused',
          },
          context,
        );
      }

      await sendWebhook(worker, {
        subscriptionId: sub.id,
        action: 'create',
        resourceId: user.id,
        data: { id: user.id },
        timestamp: eventTimestamp,
      });

      const updated = await db.webhookSubscription.findUnique({ where: { id: sub.id } });
      expect(updated?.isActive).toBe(true);
    });
  });

  describe('poisoned records', () => {
    const respondWith = (status: number, statusText: string) =>
      spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(new Response(statusText, { status, statusText })), {
          preconnect: fetch.preconnect,
        }),
      );
    const rejectDeliveries = () => respondWith(400, 'Bad Request');

    const rejection = (resourceId: string, httpStatus = 400) =>
      ({ status: 'error', resourceId, httpStatus, error: `HTTP ${httpStatus}` }) as const;

    const createRecordSubscription = async ({ withIntegration = true } = {}) => {
      const { entity: customer } = await createUser();
      const { entity: customerRelationship } = await createCustomerRelationship({
        customerModel: 'User',
        providerModel: 'User',
        customerUserId: customer.id,
        providerUserId: user.id,
      });
      const { entity: integration } = await createIntegration({
        ownerModel: 'User',
        userId: user.id,
      });
      const { entity: sub, context } = await createWebhookSubscription({
        ownerModel: 'User',
        userId: user.id,
        url: uniqueWebhookUrl('/integration'),
        resourceModel: 'CustomerRelationship',
        integrationId: withIntegration ? integration.id : null,
      });
      receivedWebhooks.length = 0;
      return { sub, context, integration, customerRelationship };
    };

    const deliver = (subscriptionId: string, resourceId: string) =>
      sendWebhook(worker, {
        subscriptionId,
        action: 'update',
        resourceId,
        data: { id: resourceId },
        timestamp: eventTimestamp,
      });

    const findRecord = (integrationId: string, customerRelationshipId: string) =>
      db.integrationRecord.findFirst({
        where: { integrationId, recordCustomerRelationshipId: customerRelationshipId },
      });

    const at = (ms: number) => new Date(Date.UTC(2026, 0, 1) + ms);
    // The delivery's id comes from Postgres uuidv7(); a host uuidv7 from "now" can sort either side of it.
    const past = (createdAtMs: number, idMs = createdAtMs) => ({
      id: Bun.randomUUIDv7('hex', at(idMs)),
      createdAt: at(createdAtMs),
    });

    it('poisons the record on the second touch once another record delivered since its first rejection', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(3) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      const record = await findRecord(integration.id, customerRelationship.id);
      expect(record?.recordModel).toBe('CustomerRelationship');
      expect(record?.poisonedAt).toBeInstanceOf(Date);
      expect(record?.poisonedReason).toBe('HTTP 400: Bad Request');
      const latest = await db.webhookEvent.findFirst({
        where: { webhookSubscriptionId: sub.id, resourceId: customerRelationship.id },
        orderBy: { id: 'desc' },
      });
      expect(latest?.httpStatus).toBe(400);
    });

    it('never counts a rate-limited (429) delivery toward the streak', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id, 429), ...past(1) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id, 429), ...past(2) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(3) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();
    });

    it('does not poison on a rate-limited (429) touch, even after enough rejections', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(3) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(4) },
        context,
      );
      respondWith(429, 'Too Many Requests');

      await deliver(sub.id, customerRelationship.id);

      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();
    });

    it('does not poison when the other record delivered before the streak began', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(1) },
        context,
      );
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(3) }, context);
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();
    });

    it('does not poison when nothing else delivered — that is the subscription circuit, not a dead record', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2) }, context);
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();
    });

    it('never counts unreachable events, and an unreachable blip mid-streak does not reset it', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent(
        {
          status: 'unreachable',
          resourceId: customerRelationship.id,
          error: 'HTTP 503',
          ...past(2),
        },
        context,
      );
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(3) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);
      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();

      await deliver(sub.id, customerRelationship.id);
      expect(
        (await findRecord(integration.id, customerRelationship.id))?.poisonedAt,
      ).toBeInstanceOf(Date);
    });

    it("resets the streak on the record's own success", async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: customerRelationship.id, ...past(3) },
        context,
      );
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(4) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();
    });

    it("orders by id: a rejection in the same millisecond but before the record's success does not count", async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1_000) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: customerRelationship.id, ...past(1_000, 1_001) },
        context,
      );
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2_000) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(3_000) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(await findRecord(integration.id, customerRelationship.id)).toBeNull();
    });

    it("orders by id: a rejection in the same millisecond but after the record's success counts", async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent(
        { status: 'success', resourceId: customerRelationship.id, ...past(1_000) },
        context,
      );
      await createWebhookEvent(
        { ...rejection(customerRelationship.id), ...past(1_000, 1_001) },
        context,
      );
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2_000) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(3_000) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(
        (await findRecord(integration.id, customerRelationship.id))?.poisonedAt,
      ).toBeInstanceOf(Date);
    });

    it('skips a poisoned record: no event, no request, while other records still deliver', async () => {
      const { sub, integration, customerRelationship } = await createRecordSubscription();
      await createIntegrationRecord(
        {
          recordModel: 'CustomerRelationship',
          poisonedAt: new Date(),
          poisonedReason: 'HTTP 400: Bad Request',
        },
        { integration, customerRelationship },
      );

      await deliver(sub.id, customerRelationship.id);

      expect(await db.webhookEvent.count({ where: { webhookSubscriptionId: sub.id } })).toBe(0);
      expect(receivedWebhooks.length).toBe(0);

      const otherResourceId = Bun.randomUUIDv7();
      await deliver(sub.id, otherResourceId);

      const delivered = await db.webhookEvent.findMany({
        where: { webhookSubscriptionId: sub.id },
      });
      expect(delivered.map((event) => [event.resourceId, event.status])).toEqual([
        [otherResourceId, 'success'],
      ]);
      expect(receivedWebhooks.length).toBe(1);
    });

    it('never poisons on a subscription without an integration', async () => {
      const { sub, context, customerRelationship } = await createRecordSubscription({
        withIntegration: false,
      });
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(2) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(3) },
        context,
      );
      rejectDeliveries();

      await deliver(sub.id, customerRelationship.id);

      expect(
        await db.integrationRecord.count({
          where: { recordCustomerRelationshipId: customerRelationship.id },
        }),
      ).toBe(0);
    });

    it('a record rejected five times in a row no longer disables a subscription that delivers other records', async () => {
      const { sub, context, integration, customerRelationship } = await createRecordSubscription();
      await createWebhookEvent({ ...rejection(customerRelationship.id), ...past(1) }, context);
      await createWebhookEvent(
        { status: 'success', resourceId: Bun.randomUUIDv7(), ...past(2) },
        context,
      );
      rejectDeliveries();

      for (let i = 0; i < 5; i++) await deliver(sub.id, customerRelationship.id);

      expect(
        (await findRecord(integration.id, customerRelationship.id))?.poisonedAt,
      ).toBeInstanceOf(Date);
      expect(
        await db.webhookEvent.count({
          where: { webhookSubscriptionId: sub.id, resourceId: customerRelationship.id },
        }),
      ).toBe(3);
      const updated = await db.webhookSubscription.findUnique({ where: { id: sub.id } });
      expect(updated?.isActive).toBe(true);
    });
  });
});
