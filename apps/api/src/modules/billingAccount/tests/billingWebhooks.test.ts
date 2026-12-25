import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { db } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { BillingAccountStatus } from '@template/db/generated/client/enums';
import { cleanupTouchedTables, createBillingAccount } from '@template/db/test';
import { Webhook } from 'standardwebhooks';
import * as emitModule from '#/appEvents/emit';
import type { BillingAccountStatusChangedPayload } from '#/appEvents/handlers/billingAccount/billingAccountStatusChanged';
import type { BillingAccountState } from '#/lib/billing';
import { verifyAndParsePolarWebhook } from '#/lib/billing/client/verifyAndParsePolarWebhook';
import { makeError } from '#/lib/errors';
import {
  activeState,
  type BillingScenario,
  billingAppFor,
  createBillingScenario,
  installFakeBillingClient,
  organizationOwned,
} from '#/modules/billingAccount/tests/billingScenario';

const secret = `whsec_${Buffer.from('billing-webhook-test-secret').toString('base64')}`;

describe('billing webhooks', () => {
  let scenario: BillingScenario;
  let app: ReturnType<typeof billingAppFor>;
  let account: BillingAccount;
  let stateAtProvider: () => BillingAccountState;
  let fakeBillingClient: ReturnType<typeof installFakeBillingClient>;

  beforeEach(async () => {
    stateAtProvider = () => activeState();
    fakeBillingClient = installFakeBillingClient({
      fetchBillingAccountState: async () => stateAtProvider(),
      verifyAndParseWebhook: (input) => verifyAndParsePolarWebhook(secret, input),
    });
    scenario = await createBillingScenario();
    app = billingAppFor(scenario.owner);
    account = (
      await createBillingAccount({
        ...organizationOwned(scenario),
        isDefault: true,
        externalCustomerId: 'customer_1',
      })
    ).entity;
  });

  afterEach(async () => {
    fakeBillingClient.restore();
    await cleanupTouchedTables(db);
  });

  const deliver = (
    payload: { type: string; data: Record<string, unknown> },
    { signature, provider = 'polar' }: { signature?: string; provider?: string } = {},
  ) => {
    const body = JSON.stringify(payload);
    const sentAt = new Date();
    return app.request(`/api/webhooks/billing/${provider}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'webhook-id': 'message_1',
        'webhook-timestamp': String(Math.floor(sentAt.getTime() / 1000)),
        'webhook-signature': signature ?? new Webhook(secret).sign('message_1', sentAt, body),
      },
      body,
    });
  };

  const stored = () => db.billingAccount.findUnique({ where: { id: account.id } });
  const customerChanged = { type: 'customer.state_changed', data: { id: 'customer_1' } };

  it('refuses a delivery whose signature is wrong, and an unknown provider', async () => {
    expect((await deliver(customerChanged, { signature: 'v1,wrong' })).status).toBe(401);
    expect((await deliver(customerChanged, { provider: 'nobody' })).status).toBe(404);
    expect((await stored())?.status).toBe(BillingAccountStatus.incomplete);
  });

  it('stores what the provider holds now, whatever the delivery says', async () => {
    expect((await deliver(customerChanged)).status).toBe(200);
    expect(await stored()).toMatchObject({
      status: BillingAccountStatus.active,
      paymentMethodLast4: '4242',
    });

    stateAtProvider = () =>
      activeState({
        status: BillingAccountStatus.pastDue,
        paymentMethodType: null,
        paymentMethodLast4: null,
      });
    expect((await deliver(customerChanged)).status).toBe(200);
    expect((await deliver(customerChanged)).status).toBe(200);
    expect(await stored()).toMatchObject({
      status: BillingAccountStatus.pastDue,
      paymentMethodType: null,
      paymentMethodLast4: null,
    });
  });

  it('emits one event for each change of status, and none for a repeated delivery', async () => {
    const emitSpy = spyOn(emitModule, 'emitAppEvent');
    try {
      expect((await deliver(customerChanged)).status).toBe(200);
      expect((await deliver(customerChanged)).status).toBe(200);
      await db.billingAccount.update({
        where: { id: account.id },
        data: { deletedAt: new Date() },
      });

      const changes = emitSpy.mock.calls
        .filter(([name]) => name === 'billingAccount.statusChanged')
        .map(([, payload]) => payload as BillingAccountStatusChangedPayload)
        .map(({ billingAccount, previousStatus }) => [previousStatus, billingAccount.status]);
      expect(changes).toEqual([
        [BillingAccountStatus.incomplete, BillingAccountStatus.active],
        [BillingAccountStatus.active, BillingAccountStatus.canceled],
      ]);
    } finally {
      emitSpy.mockRestore();
    }
  });

  it('answers with an error the provider retries when its state cannot be read', async () => {
    stateAtProvider = () => {
      throw makeError({ status: 502, message: 'Polar is unavailable' });
    };
    expect((await deliver(customerChanged)).status).toBe(502);
    expect((await stored())?.status).toBe(BillingAccountStatus.incomplete);
  });

  it('accepts and ignores other events, unknown customers and deleted accounts', async () => {
    const otherEvent = { type: 'order.created', data: { id: 'order_1' } };
    const unknownCustomer = { type: 'customer.state_changed', data: { id: 'customer_2' } };
    expect((await deliver(otherEvent)).status).toBe(200);
    expect((await deliver(unknownCustomer)).status).toBe(200);
    expect((await stored())?.status).toBe(BillingAccountStatus.incomplete);

    await db.billingAccount.update({
      where: { id: account.id },
      data: { deletedAt: new Date() },
    });
    expect((await deliver(customerChanged)).status).toBe(200);
    const deleted = await db.withDeleted(() => stored());
    expect(deleted?.status).toBe(BillingAccountStatus.canceled);
  });
});
