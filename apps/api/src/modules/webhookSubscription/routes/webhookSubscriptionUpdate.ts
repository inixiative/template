/**
 * @atlas
 * @kind route
 * @partOf feature:webhooks
 * @uses primitive:routeTemplates, primitive:authz
 */
import {
  WebhookSubscriptionScalarInputSchema,
  WebhookSubscriptionScalarSchema,
} from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { webhookUrlSchema } from '#/modules/webhookSubscription/schemas/webhookSubscriptionSchemas';

export const webhookSubscriptionUpdateRoute = updateRoute({
  model: Modules.webhookSubscription,
  permission: 'operate',
  bodySchema: WebhookSubscriptionScalarInputSchema.partial().extend({
    url: webhookUrlSchema.optional(),
  }),
  sanitizeKeys: ['resourceModel', 'ownerModel', 'userId', 'organizationId'],
  responseSchema: WebhookSubscriptionScalarSchema,
});
