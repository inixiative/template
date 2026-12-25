/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { resourceBindingUpdateRoute } from '#/modules/resourceBinding/routes/resourceBindingUpdate';
import { resourceBindingAttributeData } from '#/modules/resourceBinding/services/createResourceBinding';

export const resourceBindingUpdateController = makeController(
  resourceBindingUpdateRoute,
  async (c, respond) => {
    const binding = contextResource<'resourceBinding'>(c);
    const updated = await c.get('db').resourceBinding.update({
      where: { id: binding.id },
      data: resourceBindingAttributeData(c.req.valid('json')),
    });
    return respond.ok(updated);
  },
);
