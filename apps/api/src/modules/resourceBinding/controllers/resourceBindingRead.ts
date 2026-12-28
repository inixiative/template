/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { includeResourceBinding } from '#/modules/resourceBinding/queries/resourceBindingIncludes';
import { resourceBindingReadRoute } from '#/modules/resourceBinding/routes/resourceBindingRead';

export const resourceBindingReadController = makeController(
  resourceBindingReadRoute,
  async (c, respond) => {
    const binding = await db.resourceBinding.findUniqueOrThrow({
      where: { id: contextResource<'resourceBinding'>(c).id },
      include: includeResourceBinding,
    });
    return respond.ok(binding);
  },
);
