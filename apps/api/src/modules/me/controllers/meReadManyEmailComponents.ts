/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailComponentsAtOwner } from '#/modules/emailComponent/services/fetchEmailComponentsAtOwner';
import { meReadManyEmailComponentsRoute } from '#/modules/me/routes/meReadManyEmailComponents';

export const meReadManyEmailComponentsController = makeController(
  meReadManyEmailComponentsRoute,
  async (c, respond) => {
    const owner = { ownerModel: 'User' as const, userId: actingUser(c)!.id };
    const { data, pagination } = await fetchEmailComponentsAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
