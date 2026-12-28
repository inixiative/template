/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { organizationUserCreateResourceBindingRoute } from '#/modules/organizationUser/routes/organizationUserCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const organizationUserCreateResourceBindingController = makeController(
  organizationUserCreateResourceBindingRoute,
  async (c, respond) => respond.created(await createResourceBinding(c, c.req.valid('json'))),
);
