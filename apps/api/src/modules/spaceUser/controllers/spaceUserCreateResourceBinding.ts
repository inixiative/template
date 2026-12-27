/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';
import { spaceUserCreateResourceBindingRoute } from '#/modules/spaceUser/routes/spaceUserCreateResourceBinding';

export const spaceUserCreateResourceBindingController = makeController(
  spaceUserCreateResourceBindingRoute,
  async (c, respond) => respond.created(await createResourceBinding(c, c.req.valid('json'))),
);
