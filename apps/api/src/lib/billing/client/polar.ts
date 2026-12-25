/**
 * @atlas
 * @kind adapter
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import { BillingAccountStatus, BillingProvider } from '@template/db/generated/client/enums';
import { chunk } from 'es-toolkit';
import { makePolarError } from '#/lib/billing/client/makePolarError';
import { makePolarRequest, type PolarRequestConfig } from '#/lib/billing/client/makePolarRequest';
import { parsePolarWebhook } from '#/lib/billing/client/parsePolarWebhook';
import {
  type PolarPaymentMethod,
  type PolarSubscription,
  polarBillingAccountState,
} from '#/lib/billing/client/polarBillingAccountState';
import type { BillingClient, IngestUsageEventsResult } from '#/lib/billing/types';
import { makeError } from '#/lib/errors';

const USAGE_INGEST_BATCH_SIZE = 100;

export type PolarBillingConfig = PolarRequestConfig & {
  webhookSecret?: string;
  payAsYouGoProductId?: string;
};

const ownerMemberExternalId = (billingAccountId: string): string => `${billingAccountId}:owner`;

const isAlreadyCanceled = (status: number, data: { error?: string }): boolean =>
  status === 404 || (status === 403 && data.error === 'AlreadyCanceledSubscription');

export const createPolarBillingClient = (config: PolarBillingConfig): BillingClient => {
  const polarRequest = makePolarRequest(config);

  return {
    provider: BillingProvider.polar,

    ensureCustomer: async ({ billingAccountId, billingEmail, name }) => {
      const existing = await polarRequest<{ id: string }>(
        'GET',
        `/v1/customers/external/${billingAccountId}`,
      );
      if (existing.status === 200) return { externalCustomerId: existing.data.id };
      if (existing.status !== 404) throw makePolarError('ensureCustomer', existing);

      // why: Polar allows one individual customer per email; a team's owner member may repeat one
      const created = await polarRequest<{ id: string }>('POST', '/v1/customers/', {
        external_id: billingAccountId,
        name,
        type: 'team',
        owner: {
          email: billingEmail,
          name,
          external_id: ownerMemberExternalId(billingAccountId),
        },
      });
      if (created.status !== 201) throw makePolarError('ensureCustomer', created);
      return { externalCustomerId: created.data.id };
    },

    updateCustomer: async ({ externalCustomerId, billingEmail, name }) => {
      if (name !== undefined) {
        const renamed = await polarRequest('PATCH', `/v1/customers/${externalCustomerId}`, {
          name,
        });
        if (renamed.status !== 200) throw makePolarError('updateCustomer', renamed);
      }

      const members = await polarRequest<{ items: { id: string; role: string }[] }>(
        'GET',
        `/v1/members/?customer_id=${externalCustomerId}`,
      );
      if (members.status !== 200) throw makePolarError('updateCustomer', members);
      const ownerMember = members.data.items.find(({ role }) => role === 'owner');
      if (!ownerMember)
        throw makeError({ status: 422, message: 'Polar customer has no owner member to update' });

      const updated = await polarRequest('PATCH', `/v1/members/${ownerMember.id}`, {
        email: billingEmail,
        name,
      });
      if (updated.status !== 200) throw makePolarError('updateCustomer', updated);
    },

    createSetupSession: async ({ billingAccountId, successUrl, returnUrl }) => {
      if (!config.payAsYouGoProductId)
        throw makeError({
          status: 503,
          message: 'Polar pay-as-you-go product ID is not configured',
        });

      const checkout = await polarRequest<{ id: string; url: string; expires_at: string | null }>(
        'POST',
        '/v1/checkouts/',
        {
          products: [config.payAsYouGoProductId],
          external_customer_id: billingAccountId,
          success_url: successUrl,
          return_url: returnUrl,
        },
      );
      if (checkout.status !== 201) throw makePolarError('createSetupSession', checkout);

      const { id, url, expires_at: expiresAt } = checkout.data;
      return { url, externalSessionId: id, expiresAt: expiresAt ? new Date(expiresAt) : null };
    },

    createPortalSession: async ({ billingAccountId, returnUrl }) => {
      const session = await polarRequest<{ customer_portal_url: string }>(
        'POST',
        '/v1/customer-sessions/',
        {
          external_customer_id: billingAccountId,
          external_member_id: ownerMemberExternalId(billingAccountId),
          return_url: returnUrl,
        },
      );
      if (session.status !== 201) throw makePolarError('createPortalSession', session);
      return { url: session.data.customer_portal_url };
    },

    cancelBillingAccount: async ({ billingAccountId, externalSubscriptionId }) => {
      // why: only revoking the subscription bills the usage so far; deleting the customer drops it
      if (externalSubscriptionId) {
        const revoked = await polarRequest<{ error?: string }>(
          'DELETE',
          `/v1/subscriptions/${externalSubscriptionId}`,
        );
        if (revoked.status !== 200 && !isAlreadyCanceled(revoked.status, revoked.data))
          throw makePolarError('cancelBillingAccount', revoked);
      }

      const deleted = await polarRequest('DELETE', `/v1/customers/external/${billingAccountId}`);
      if (deleted.status !== 204 && deleted.status !== 404)
        throw makePolarError('cancelBillingAccount', deleted);
    },

    fetchBillingAccountState: async ({ billingAccountId }) => {
      const customer = await polarRequest<{ id: string }>(
        'GET',
        `/v1/customers/external/${billingAccountId}`,
      );
      if (customer.status === 404)
        return {
          ...polarBillingAccountState(null, [], []),
          status: BillingAccountStatus.canceled,
        };
      if (customer.status !== 200) throw makePolarError('fetchBillingAccountState', customer);

      const [subscriptions, paymentMethods] = await Promise.all([
        polarRequest<{ items: PolarSubscription[] }>(
          'GET',
          `/v1/subscriptions/?customer_id=${customer.data.id}&limit=100`,
        ),
        polarRequest<{ items: PolarPaymentMethod[] }>(
          'GET',
          `/v1/customers/${customer.data.id}/payment-methods?limit=100`,
        ),
      ]);
      for (const response of [subscriptions, paymentMethods])
        if (response.status !== 200) throw makePolarError('fetchBillingAccountState', response);

      return polarBillingAccountState(
        customer.data.id,
        subscriptions.data.items,
        paymentMethods.data.items,
      );
    },

    ingestUsageEvents: async (events) => {
      const result: IngestUsageEventsResult = { accepted: 0, rejected: [] };

      for (const batch of chunk(events, USAGE_INGEST_BATCH_SIZE)) {
        const ingested = await polarRequest<{ inserted: number; duplicates: number }>(
          'POST',
          '/v1/events/ingest',
          {
            events: batch.map((event) => ({
              external_id: event.idempotencyKey,
              name: event.meterName,
              external_customer_id: event.billingAccountId,
              timestamp: event.occurredAt.toISOString(),
              metadata: { ...event.metadata, value: event.value },
            })),
          },
        );

        if (ingested.status === 200) {
          result.accepted += ingested.data.inserted + ingested.data.duplicates;
          continue;
        }

        const { message } = makePolarError('ingestUsageEvents', ingested);
        const retryable = ingested.status >= 500 || ingested.status === 429;
        for (const { idempotencyKey } of batch)
          result.rejected.push({ idempotencyKey, reason: message, retryable });
      }

      return result;
    },

    parseWebhook: (input) => parsePolarWebhook(config.webhookSecret, input),
  };
};
