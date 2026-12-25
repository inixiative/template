/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import { Webhook, WebhookVerificationError } from 'standardwebhooks';
import type { ParseWebhookInput, ParseWebhookResult } from '#/lib/billing/types';
import { makeError } from '#/lib/errors';

type PolarWebhookPayload = {
  type: string;
  data: { id: string; customer_id?: string };
};

// why: Polar signs its older `polar_whs_` secrets with the raw string; only `whsec_` ones hold base64
const webhookFor = (secret: string): Webhook =>
  secret.startsWith('whsec_') ? new Webhook(secret) : new Webhook(secret, { format: 'raw' });

const verifiedPayload = (secret: string, { rawBody, headers }: ParseWebhookInput) => {
  try {
    return webhookFor(secret).verify(rawBody, Object.fromEntries(headers)) as PolarWebhookPayload;
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) throw error;
    throw makeError({ status: 401, message: `Billing webhook refused: ${error.message}` });
  }
};

export const parsePolarWebhook = (
  secret: string | undefined,
  input: ParseWebhookInput,
): ParseWebhookResult => {
  if (!secret) throw makeError({ status: 503, message: 'Polar webhook secret is not configured' });

  const { type, data } = verifiedPayload(secret, input);
  if (type === 'customer.state_changed') return { externalCustomerId: data.id };
  if (type.startsWith('subscription.')) return { externalCustomerId: data.customer_id ?? null };
  return { externalCustomerId: null };
};
