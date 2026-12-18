/**
 * @atlas
 * @kind route
 * @partOf feature:webhooks
 * @uses primitive:routeTemplates, primitive:authz
 */
import { WebhookEventScalarSchema, WebhookSubscriptionScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const webhookSubscriptionReadRoute = readRoute({
  model: Modules.webhookSubscription,
  permission: 'read',
  responseSchema: WebhookSubscriptionScalarSchema.extend({
    webhookEvents: WebhookEventScalarSchema.array(),
  }),
});
