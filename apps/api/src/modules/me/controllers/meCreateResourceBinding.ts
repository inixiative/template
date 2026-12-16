/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { meCreateResourceBindingRoute } from '#/modules/me/routes/meCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const meCreateResourceBindingController = makeController(
  meCreateResourceBindingRoute,
  async (c, respond) => {
    const user = actingUser(c)!;
    const permix = c.get('permix');
    const body = c.req.valid('json');
    const binding = await createResourceBinding(permix, { model: 'User', id: user.id }, body);
    return respond.created(binding);
  },
);
