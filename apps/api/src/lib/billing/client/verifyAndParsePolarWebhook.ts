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

export const verifyAndParsePolarWebhook = (
  secret: string | undefined,
  { rawBody, headers }: VerifyAndParseWebhookInput,
): VerifyAndParseWebhookResult => {
  if (!secret) throw makeError({ status: 503, message: 'Polar webhook secret is not configured' });

  try {
    const { type, data } = new Webhook(secret).verify(
      rawBody,
      headers.toJSON(),
    ) as PolarWebhookPayload;
    return { externalCustomerId: type === 'customer.state_changed' ? data.id : null };
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) throw error;
    throw makeError({ status: 401, message: `Billing webhook refused: ${error.message}` });
  }
};
