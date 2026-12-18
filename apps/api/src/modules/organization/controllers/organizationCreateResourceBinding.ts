/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationCreateResourceBindingRoute } from '#/modules/organization/routes/organizationCreateResourceBinding';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';

export const organizationCreateResourceBindingController = makeController(
  organizationCreateResourceBindingRoute,
  async (c, respond) => {
    const organization = contextResource<'organization'>(c);
    const permix = c.get('permix');
    const body = c.req.valid('json');
    const binding = await createResourceBinding(
      permix,
      { model: 'Organization', id: organization.id },
      body,
    );
    return respond.created(binding);
  },
);
