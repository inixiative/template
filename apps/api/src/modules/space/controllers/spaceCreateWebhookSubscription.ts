/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { spaceCreateWebhookSubscriptionRoute } from '#/modules/space/routes/spaceCreateWebhookSubscription';

export const spaceCreateWebhookSubscriptionController = makeController(
  spaceCreateWebhookSubscriptionRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const body = c.req.valid('json');

    const subscription = await db.webhookSubscription.create({
      data: {
        ...body,
        ownerModel: 'Space',
        spaceId: space.id,
      },
    });

    return respond.created(subscription);
  },
);
