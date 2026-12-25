/**
 * @atlas
 * @kind adapter
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import { ApiError, type ApiSend } from '@inixiative/api-client';
import { type ApiOperation, bearerAuth } from '@inixiative/api-client/operation';
import { BillingAccountStatus, BillingProvider } from '@template/db/generated/client/enums';
import { polarBillingAccountState } from '#/lib/billing/client/polarBillingAccountState';
import { polarOperations } from '#/lib/billing/client/polarOperations';
import { polarRequestError } from '#/lib/billing/client/polarRequestError';
import { verifyAndParsePolarWebhook } from '#/lib/billing/client/verifyAndParsePolarWebhook';
import type { BillingClient } from '#/lib/billing/types';
import { makeError } from '#/lib/errors';

export type PolarBillingConfig = {
  apiKey?: string;
  sandbox?: boolean;
  webhookSecret?: string;
  payAsYouGoProductId?: string;
  send?: ApiSend;
};

type PolarOperation<Input, Output> = ApiOperation<
  Input,
  Output,
  { key: string },
  Record<never, never>
>;

const ownerMemberExternalId = (billingAccountId: string): string => `${billingAccountId}:owner`;

export const createPolarBillingClient = (config: PolarBillingConfig): BillingClient => {
  const apiClient = {
    baseUrl: config.sandbox ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh',
    auth: bearerAuth(async () => {
      if (config.apiKey) return config.apiKey;
      throw makeError({ status: 503, message: 'Polar API key is not configured' });
    }),
    send: config.send,
  };

  const request = async <Input, Output>(
    operation: PolarOperation<Input, Output>,
    input: Input,
  ): Promise<Output> => {
    try {
      return await operation(apiClient, input);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      throw polarRequestError(operation.definition.key, error);
    }
  };

  return {
    provider: BillingProvider.polar,

    ensureCustomer: async ({ billingAccountId, billingEmail, name }) => {
      const existing = await request(polarOperations['customers.read'], { billingAccountId });
      if (existing) return { externalCustomerId: existing };

      // why: Polar allows one individual customer per email; a team's owner member may repeat one
      const externalCustomerId = await request(polarOperations['customers.create'], {
        external_id: billingAccountId,
        name,
        type: 'team',
        owner: {
          email: billingEmail,
          name,
          external_id: ownerMemberExternalId(billingAccountId),
        },
      });
      return { externalCustomerId };
    },

    updateCustomer: async ({ externalCustomerId, billingEmail, name }) => {
      if (name !== undefined)
        await request(polarOperations['customers.update'], { externalCustomerId, name });

      const members = await request(polarOperations['members.list'], { externalCustomerId });
      const owner = members.find(({ role }) => role === 'owner');
      if (!owner) throw new Error('Polar customer has no owner member to update');
      await request(polarOperations['members.update'], {
        memberId: owner.id,
        email: billingEmail,
        name,
      });
    },

    createSetupSession: async ({ billingAccountId, successUrl, returnUrl }) => {
      if (!config.payAsYouGoProductId)
        throw makeError({
          status: 503,
          message: 'Polar pay-as-you-go product ID is not configured',
        });
      return request(polarOperations['checkouts.create'], {
        products: [config.payAsYouGoProductId],
        external_customer_id: billingAccountId,
        success_url: successUrl,
        return_url: returnUrl,
      });
    },

    createPortalSession: ({ billingAccountId, returnUrl }) =>
      request(polarOperations['customerSessions.create'], {
        external_customer_id: billingAccountId,
        external_member_id: ownerMemberExternalId(billingAccountId),
        return_url: returnUrl,
      }),

    cancelBillingAccount: async ({ billingAccountId }) => {
      const externalCustomerId = await request(polarOperations['customers.read'], {
        billingAccountId,
      });
      if (!externalCustomerId) return;

      // why: only revoking a subscription bills the usage so far; deleting the customer drops it
      const subscriptions = await request(polarOperations['subscriptions.list'], {
        externalCustomerId,
      });
      for (const { id, ended_at: endedAt } of subscriptions)
        if (!endedAt)
          await request(polarOperations['subscriptions.revoke'], { subscriptionId: id });

      await request(polarOperations['customers.delete'], { billingAccountId });
    },

    fetchBillingAccountState: async ({ billingAccountId }) => {
      const externalCustomerId = await request(polarOperations['customers.read'], {
        billingAccountId,
      });
      if (!externalCustomerId)
        return {
          ...polarBillingAccountState(null, [], []),
          status: BillingAccountStatus.canceled,
        };

      const [subscriptions, paymentMethods] = await Promise.all([
        request(polarOperations['subscriptions.list'], { externalCustomerId }),
        request(polarOperations['paymentMethods.list'], { externalCustomerId }),
      ]);
      return polarBillingAccountState(externalCustomerId, subscriptions, paymentMethods);
    },

    ingestUsageEvents: (events) =>
      request(polarOperations['events.ingest'], {
        events: events.map((event) => ({
          external_id: event.idempotencyKey,
          name: event.meterName,
          external_customer_id: event.billingAccountId,
          timestamp: event.occurredAt.toISOString(),
          metadata: { ...event.metadata, value: event.value },
        })),
      }),

    verifyAndParseWebhook: (input) => verifyAndParsePolarWebhook(config.webhookSecret, input),
  };
};
