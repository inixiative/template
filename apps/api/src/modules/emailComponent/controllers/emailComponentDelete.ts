/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailComponentDeleteRoute } from '#/modules/emailComponent/routes/emailComponentDelete';

export const emailComponentDeleteController = makeController(
  emailComponentDeleteRoute,
  async (c, respond) => {
    const component = contextResource<'emailComponent'>(c);
    await db.emailComponent.update({
      where: { id: component.id },
      data: { deletedAt: new Date() },
    });
    return respond.noContent();
  },
);
