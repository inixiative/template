/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { resourceBindingDeleteRoute } from '#/modules/resourceBinding/routes/resourceBindingDelete';

export const resourceBindingDeleteController = makeController(
  resourceBindingDeleteRoute,
  async (c, respond) => {
    const db = c.get('db');
    const binding = contextResource<'resourceBinding'>(c);
    await db.resourceBinding.update({
      where: { id: binding.id },
      data: { deletedAt: new Date() },
    });
    return respond.noContent();
  },
);
