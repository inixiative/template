/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { makeController } from '#/lib/utils/makeController';
import { organizationCreateResourceBindingRoute } from '#/modules/organization/routes/organizationCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const organizationCreateResourceBindingController = makeController(
  organizationCreateResourceBindingRoute,
  async (c, respond) => respond.created(await createResourceBinding(c, c.req.valid('json'))),
);
