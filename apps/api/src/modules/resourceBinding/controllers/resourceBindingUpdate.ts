/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { resourceBindingUpdateRoute } from '#/modules/resourceBinding/routes/resourceBindingUpdate';
import { updateResourceBinding } from '#/modules/resourceBinding/services/updateResourceBinding';

export const resourceBindingUpdateController = makeController(
  resourceBindingUpdateRoute,
  async (c, respond) => {
    const binding = contextResource<'resourceBinding'>(c);
    const body = c.req.valid('json');
    const updated = await updateResourceBinding(binding.id, body);
    return respond.ok(updated);
  },
);
