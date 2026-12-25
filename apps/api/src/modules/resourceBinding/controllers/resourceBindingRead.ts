/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { resourceBindingReadRoute } from '#/modules/resourceBinding/routes/resourceBindingRead';

export const resourceBindingReadController = makeController(
  resourceBindingReadRoute,
  async (c, respond) => {
    const binding = contextResource<'resourceBinding'>(c);
    return respond.ok(binding);
  },
);
