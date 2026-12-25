import { describe, expect, it } from 'bun:test';
import { BillingAccountStatus } from '@template/db/generated/client/enums';
import { Webhook } from 'standardwebhooks';
import { createPolarBillingClient } from '#/lib/billing/client/polar';

type Reply = [status: number, body?: unknown];
type SentRequest = { method: string; path: string; body: unknown };

const SANDBOX = 'https://sandbox-api.polar.sh';

/** A client over canned replies keyed `METHOD /path`; an unlisted request answers 500. */
const clientReplying = (replies: Record<string, Reply>) => {
  const sent: SentRequest[] = [];
  const client = createPolarBillingClient({
    apiKey: 'test_key',
    sandbox: true,
    payAsYouGoProductId: 'product_1',
    send: async (request) => {
      const { method } = request;
      const path = request.url.replace(SANDBOX, '');
      const text = await request.text();
      sent.push({ method, path, body: text ? JSON.parse(text) : undefined });
      const [status, body] = replies[`${method} ${path}`] ?? [500, { detail: 'unlisted' }];
      return new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  return { client, sent };
};

const input = { billingAccountId: 'account_1' };

describe('createPolarBillingClient', () => {
  describe('ensureCustomer', () => {
    const lookup = 'GET /v1/customers/external/account_1';
    const customer = { ...input, billingEmail: 'billing@acme.test', name: 'Acme' };

    it('reuses the customer that already carries the account id', async () => {
      const { client, sent } = clientReplying({ [lookup]: [200, { id: 'customer_1' }] });
      expect(await client.ensureCustomer(customer)).toEqual({ externalCustomerId: 'customer_1' });
      expect(sent).toHaveLength(1);
    });

    it('creates a team customer, so accounts may repeat an email', async () => {
      const { client, sent } = clientReplying({
        [lookup]: [404, {}],
        'POST /v1/customers/': [201, { id: 'customer_1' }],
      });
      expect(await client.ensureCustomer(customer)).toEqual({ externalCustomerId: 'customer_1' });
      expect(sent[1].body).toEqual({
        external_id: 'account_1',
        name: 'Acme',
        type: 'team',
        owner: { email: 'billing@acme.test', name: 'Acme', external_id: 'account_1:owner' },
      });
    });

    it('does not create one when the lookup itself fails', async () => {
      const { client, sent } = clientReplying({ [lookup]: [503, { detail: 'down' }] });
      await expect(client.ensureCustomer(customer)).rejects.toThrow(
        'customers.read failed (503): down',
      );
      expect(sent).toHaveLength(1);
    });

    it.each([
      [422, 422],
      [401, 502],
      [429, 502],
      [500, 502],
    ])('answers a Polar %i with a %i', async (polarStatus, status) => {
      const detail = [{ msg: 'value is not a valid email address' }];
      const { client } = clientReplying({
        [lookup]: [404, {}],
        'POST /v1/customers/': [polarStatus, { detail }],
      });
      await expect(client.ensureCustomer(customer)).rejects.toMatchObject({ status });
    });

    it('needs an API key', async () => {
      const client = createPolarBillingClient({});
      await expect(client.ensureCustomer(customer)).rejects.toMatchObject({ status: 503 });
    });
  });

  it('updateCustomer renames the customer and moves the owner member to the new email', async () => {
    const { client, sent } = clientReplying({
      'PATCH /v1/customers/customer_1': [200, {}],
      'GET /v1/members/?customer_id=customer_1': [200, { items: [{ id: 'm_1', role: 'owner' }] }],
      'PATCH /v1/members/m_1': [200, {}],
    });
    await client.updateCustomer({
      externalCustomerId: 'customer_1',
      name: 'Acme 2',
      billingEmail: 'new@acme.test',
    });
    expect(sent.filter(({ method }) => method === 'PATCH').map(({ body }) => body)).toEqual([
      { name: 'Acme 2' },
      { email: 'new@acme.test', name: 'Acme 2' },
    ]);
  });

  it('opens checkout and the portal for the account', async () => {
    const { client, sent } = clientReplying({
      'POST /v1/checkouts/': [201, { id: 'checkout_1', url: 'https://polar.test/pay' }],
      'POST /v1/customer-sessions/': [201, { customer_portal_url: 'https://polar.test/portal' }],
    });
    const returnUrl = 'https://app.example.com/billing';
    const setup = await client.createSetupSession({ ...input, successUrl: returnUrl, returnUrl });
    expect(setup).toEqual({ url: 'https://polar.test/pay' });
    expect(await client.createPortalSession({ ...input, returnUrl })).toEqual({
      url: 'https://polar.test/portal',
    });
    expect(sent.map(({ body }) => body)).toEqual([
      {
        products: ['product_1'],
        external_customer_id: 'account_1',
        success_url: returnUrl,
        return_url: returnUrl,
      },
      {
        external_customer_id: 'account_1',
        external_member_id: 'account_1:owner',
        return_url: returnUrl,
      },
    ]);
  });

  describe('fetchBillingAccountState', () => {
    const replies = (subscriptions: Reply, paymentMethods: Reply = [200, { items: [] }]) => ({
      'GET /v1/customers/external/account_1': [200, { id: 'customer_1' }] as Reply,
      'GET /v1/subscriptions/?customer_id=customer_1&limit=100': subscriptions,
      'GET /v1/customers/customer_1/payment-methods?limit=100': paymentMethods,
    });
    const subscription = (id: string, status: string, end = '2027-01-01T00:00:00Z') => ({
      id,
      status,
      current_period_start: '2026-12-01T00:00:00Z',
      current_period_end: end,
      cancel_at_period_end: false,
    });

    it('takes the most usable subscription and the default card', async () => {
      const { client } = clientReplying(
        replies(
          [
            200,
            {
              items: [
                subscription('past_due', 'past_due', '2027-06-01T00:00:00Z'),
                subscription('older', 'active'),
                subscription('newer', 'trialing', '2027-02-01T00:00:00Z'),
              ],
            },
          ],
          [
            200,
            {
              items: [
                { type: 'card', is_default: false, method_metadata: { last4: '1111' } },
                {
                  type: 'card',
                  is_default: true,
                  method_metadata: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2029 },
                },
              ],
            },
          ],
        ),
      );
      expect(await client.fetchBillingAccountState(input)).toEqual({
        externalCustomerId: 'customer_1',
        status: BillingAccountStatus.active,
        currentPeriodStart: new Date('2026-12-01T00:00:00Z'),
        currentPeriodEnd: new Date('2027-02-01T00:00:00Z'),
        cancelAtPeriodEnd: false,
        paymentMethod: { type: 'card', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2029 },
      });
    });

    it.each([
      ['trialing', BillingAccountStatus.active],
      ['active', BillingAccountStatus.active],
      ['past_due', BillingAccountStatus.pastDue],
      ['incomplete', BillingAccountStatus.incomplete],
      ['incomplete_expired', BillingAccountStatus.expired],
      ['unpaid', BillingAccountStatus.expired],
      ['paused', BillingAccountStatus.expired],
      ['trial_ended', BillingAccountStatus.expired],
      ['canceled', BillingAccountStatus.canceled],
    ])('reads Polar status %s as %s', async (polarStatus, status) => {
      const items = [subscription('subscription_1', polarStatus)];
      const { client } = clientReplying(replies([200, { items }]));
      expect((await client.fetchBillingAccountState(input)).status).toBe(status);
    });

    it('is incomplete with no subscription, and canceled once Polar has no such customer', async () => {
      const { client } = clientReplying(replies([200, { items: [] }]));
      expect(await client.fetchBillingAccountState(input)).toMatchObject({
        externalCustomerId: 'customer_1',
        status: BillingAccountStatus.incomplete,
        paymentMethod: null,
      });

      const { client: withoutCustomer } = clientReplying({
        'GET /v1/customers/external/account_1': [404, {}],
      });
      expect(await withoutCustomer.fetchBillingAccountState(input)).toMatchObject({
        externalCustomerId: null,
        status: BillingAccountStatus.canceled,
      });
    });

    it('throws when any part cannot be read or a status is unknown', async () => {
      const unreadable = clientReplying(replies([500, { detail: 'down' }]));
      await expect(unreadable.client.fetchBillingAccountState(input)).rejects.toThrow('(500)');

      const items = [subscription('subscription_1', 'frozen')];
      const unknown = clientReplying(replies([200, { items }]));
      await expect(unknown.client.fetchBillingAccountState(input)).rejects.toThrow("'frozen'");
    });
  });

  describe('cancelBillingAccount', () => {
    const lookup = 'GET /v1/customers/external/account_1';
    const list = 'GET /v1/subscriptions/?customer_id=customer_1&limit=100';
    const revoke = (id: string) => `DELETE /v1/subscriptions/${id}`;
    const remove = 'DELETE /v1/customers/external/account_1';
    const subscription = (id: string, endedAt: string | null = null) => ({
      id,
      status: 'active',
      cancel_at_period_end: false,
      ended_at: endedAt,
    });
    const deletions = (sent: SentRequest[]) =>
      sent
        .filter(({ method }) => method === 'DELETE')
        .map(({ method, path }) => `${method} ${path}`);

    it('revokes every subscription that has not ended, then deletes the customer', async () => {
      const items = [
        subscription('first'),
        subscription('ended', '2026-12-01T00:00:00Z'),
        subscription('second'),
      ];
      const { client, sent } = clientReplying({
        [lookup]: [200, { id: 'customer_1' }],
        [list]: [200, { items }],
        [revoke('first')]: [200, {}],
        [revoke('second')]: [200, {}],
        [remove]: [204],
      });
      await client.cancelBillingAccount(input);
      expect(deletions(sent)).toEqual([revoke('first'), revoke('second'), remove]);
    });

    it('has nothing to do once Polar has no such customer', async () => {
      const { client, sent } = clientReplying({ [lookup]: [404, {}] });
      await client.cancelBillingAccount(input);
      expect(sent).toHaveLength(1);
    });

    it('keeps the customer when revoking fails, so the job retries with usage still billable', async () => {
      const { client, sent } = clientReplying({
        [lookup]: [200, { id: 'customer_1' }],
        [list]: [200, { items: [subscription('first')] }],
        [revoke('first')]: [403, { error: 'NotPermitted' }],
      });
      await expect(client.cancelBillingAccount(input)).rejects.toThrow('(403)');
      expect(deletions(sent)).toEqual([revoke('first')]);
    });
  });

  it('sends usage in one request, and throws when Polar does not take it', async () => {
    const event = {
      ...input,
      idempotencyKey: 'event_1',
      meterName: 'computeSeconds',
      value: 12.5,
      occurredAt: new Date('2026-12-01T12:00:00Z'),
    };
    const ingest = 'POST /v1/events/ingest';
    const accepting = clientReplying({ [ingest]: [200, { inserted: 1, duplicates: 1 }] });
    await accepting.client.ingestUsageEvents([event, { ...event, idempotencyKey: 'event_2' }]);
    expect(accepting.sent).toHaveLength(1);
    expect(accepting.sent[0].body).toMatchObject({
      events: [
        {
          external_id: 'event_1',
          external_customer_id: 'account_1',
          name: 'computeSeconds',
          metadata: { value: 12.5 },
        },
        { external_id: 'event_2' },
      ],
    });

    const failing = clientReplying({ [ingest]: [503, { detail: 'down' }] });
    await expect(failing.client.ingestUsageEvents([event])).rejects.toMatchObject({ status: 502 });
  });

  describe('verifyAndParseWebhook', () => {
    const base64Secret = `whsec_${Buffer.from('polar-test-secret').toString('base64')}`;
    const rawSecret = 'polar_whs_older_secret';
    const signed = (webhook: Webhook, body: unknown, sentAt = new Date()) => {
      const rawBody = JSON.stringify(body);
      return {
        rawBody,
        headers: new Headers({
          'Webhook-Id': 'message_1',
          'Webhook-Timestamp': String(Math.floor(sentAt.getTime() / 1000)),
          'Webhook-Signature': webhook.sign('message_1', sentAt, rawBody),
        }),
      };
    };
    const customerChanged = { type: 'customer.state_changed', data: { id: 'customer_1' } };

    it.each([
      ['whsec_', base64Secret, new Webhook(base64Secret)],
      ['older raw', rawSecret, new Webhook(rawSecret, { format: 'raw' })],
    ])('accepts a delivery signed with a %s secret', (_, webhookSecret, webhook) => {
      const client = createPolarBillingClient({ webhookSecret });
      expect(client.verifyAndParseWebhook(signed(webhook, customerChanged))).toEqual({
        externalCustomerId: 'customer_1',
      });
    });

    it('names nobody for an event other than a changed customer', () => {
      const client = createPolarBillingClient({ webhookSecret: base64Secret });
      const updated = { type: 'subscription.updated', data: { id: 's_1' } };
      expect(client.verifyAndParseWebhook(signed(new Webhook(base64Secret), updated))).toEqual({
        externalCustomerId: null,
      });
    });

    it('refuses a changed body, an old delivery and a missing secret', () => {
      const client = createPolarBillingClient({ webhookSecret: base64Secret });
      const webhook = new Webhook(base64Secret);
      const delivery = signed(webhook, customerChanged);
      expect(() =>
        client.verifyAndParseWebhook({ ...delivery, rawBody: `${delivery.rawBody} ` }),
      ).toThrow(/signature/i);
      const tenMinutesAgo = new Date(Date.now() - 600_000);
      expect(() =>
        client.verifyAndParseWebhook(signed(webhook, customerChanged, tenMinutesAgo)),
      ).toThrow(/old/i);
      expect(() => createPolarBillingClient({}).verifyAndParseWebhook(delivery)).toThrow(
        'not configured',
      );
    });
  });
});
