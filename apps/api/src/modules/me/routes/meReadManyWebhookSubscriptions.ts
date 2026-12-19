/**
 * @atlas
 * @kind route
 * @partOf feature:users
 * @uses primitive:routeTemplates, feature:webhooks
 */
import { WebhookSubscriptionScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meReadManyWebhookSubscriptionsRoute = readRoute({
  model: Modules.me,
  submodelPermission: 'read',
  submodel: Modules.webhookSubscription,
  many: true,
  skipId: true,
  paginate: true,
  filterLens: { parent: lensFor('WebhookSubscription') },
  responseSchema: WebhookSubscriptionScalarSchema,
  tags: [OpenApiTags.me, OpenApiTags.webhookSubscription],
});
