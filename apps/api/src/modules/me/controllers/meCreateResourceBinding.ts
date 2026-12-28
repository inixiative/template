/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { meCreateResourceBindingRoute } from '#/modules/me/routes/meCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const meCreateResourceBindingController = makeController(
  meCreateResourceBindingRoute,
  async (c, respond) => respond.created(await createResourceBinding(c, c.req.valid('json'))),
);
