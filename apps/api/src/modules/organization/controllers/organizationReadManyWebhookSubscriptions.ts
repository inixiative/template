/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { paginate } from '#/lib/prisma/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadManyWebhookSubscriptionsRoute } from '#/modules/organization/routes/organizationReadManyWebhookSubscriptions';

export const organizationReadManyWebhookSubscriptionsController = makeController(
  organizationReadManyWebhookSubscriptionsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.webhookSubscription, {
      where: submodelOwnerWhere(c),
    });

    return respond.ok(data, { pagination });
  },
);
