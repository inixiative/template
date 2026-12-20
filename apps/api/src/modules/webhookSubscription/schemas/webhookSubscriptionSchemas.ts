/**
 * @atlas
 * @kind schema
 * @partOf feature:webhooks
 * @uses none
 */
import {
  WebhookSubscriptionScalarInputSchema,
  WebhookSubscriptionScalarSchema,
} from '@template/db';
import { z } from 'zod';
import { validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

export const webhookUrlSchema = z.string().superRefine((url, ctx) => {
  try {
    validatePublicUrl(url, { label: 'Webhook URL' });
  } catch (error) {
    ctx.addIssue({
      code: 'custom',
      message: error instanceof Error ? error.message : 'Invalid webhook URL',
    });
  }
});

export const webhookSubscriptionCreateBodySchema = WebhookSubscriptionScalarInputSchema.pick({
  resourceModel: true,
  url: true,
}).extend({ url: webhookUrlSchema });

export const webhookSubscriptionReadResponseSchema = WebhookSubscriptionScalarSchema;
