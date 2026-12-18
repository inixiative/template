/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { createResourceBinding } from '#/modules/resourceBinding/services/createResourceBinding';
import { spaceCreateResourceBindingRoute } from '#/modules/space/routes/spaceCreateResourceBinding';

export const spaceCreateResourceBindingController = makeController(
  spaceCreateResourceBindingRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const permix = c.get('permix');
    const body = c.req.valid('json');
    const binding = await createResourceBinding(permix, { model: 'Space', id: space.id }, body);
    return respond.created(binding);
  },
);
