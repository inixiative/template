/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';
import { spaceCreateResourceBindingRoute } from '#/modules/space/routes/spaceCreateResourceBinding';

export const spaceCreateResourceBindingController = makeController(
  spaceCreateResourceBindingRoute,
  async (c, respond) => respond.created(await createResourceBinding(c, c.req.valid('json'))),
);
