/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:billing
 * @uses primitive:errors
 */
import { Webhook, WebhookVerificationError } from 'standardwebhooks';
import type { VerifyAndParseWebhookInput, VerifyAndParseWebhookResult } from '#/lib/billing/types';
import { makeError } from '#/lib/errors';

type PolarWebhookPayload = { type: string; data: { id: string } };

// why: Polar signs its older `polar_whs_` secrets with the raw string; only `whsec_` ones hold base64
const webhookFor = (secret: string): Webhook =>
  secret.startsWith('whsec_') ? new Webhook(secret) : new Webhook(secret, { format: 'raw' });

export const verifyAndParsePolarWebhook = (
  secret: string | undefined,
  { rawBody, headers }: VerifyAndParseWebhookInput,
): VerifyAndParseWebhookResult => {
  if (!secret) throw makeError({ status: 503, message: 'Polar webhook secret is not configured' });

  try {
    const { type, data } = webhookFor(secret).verify(
      rawBody,
      headers.toJSON(),
    ) as PolarWebhookPayload;
    return { externalCustomerId: type === 'customer.state_changed' ? data.id : null };
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) throw error;
    throw makeError({ status: 401, message: `Billing webhook refused: ${error.message}` });
  }
};
