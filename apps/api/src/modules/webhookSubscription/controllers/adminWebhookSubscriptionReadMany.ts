/**
 * @atlas
 * @kind controller
 * @partOf feature:webhooks, superadmin
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { adminWebhookSubscriptionReadManyRoute } from '#/modules/webhookSubscription/routes/adminWebhookSubscriptionReadMany';

export const adminWebhookSubscriptionReadManyController = makeController(
  adminWebhookSubscriptionReadManyRoute,
  async (c, respond) => {
    const { ownerModel, userId, organizationId, resourceModel, isActive } = c.req.valid('query');

    const { data, pagination } = await paginate(c, db.webhookSubscription, {
      where: {
        ...(ownerModel && { ownerModel }),
        ...(userId && { userId }),
        ...(organizationId && { organizationId }),
        ...(resourceModel && { resourceModel }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return respond.ok(data, { pagination });
  },
);
