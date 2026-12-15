/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplatesAtOwner } from '#/modules/emailTemplate/services/fetchEmailTemplatesAtOwner';
import { meReadManyEmailTemplatesRoute } from '#/modules/me/routes/meReadManyEmailTemplates';

export const meReadManyEmailTemplatesController = makeController(
  meReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const owner = { ownerModel: 'User' as const, userId: actingUser(c)!.id };
    const { data, pagination } = await fetchEmailTemplatesAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
