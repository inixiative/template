/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { toPrismaJsonValue } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { resourceBindingUpdateRoute } from '#/modules/resourceBinding/routes/resourceBindingUpdate';

export const resourceBindingUpdateController = makeController(
  resourceBindingUpdateRoute,
  async (c, respond) => {
    const binding = contextResource<'resourceBinding'>(c);
    const body = c.req.valid('json');
    const updated = await c.get('db').resourceBinding.update({
      where: { id: binding.id },
      data: {
        ...(body.order !== undefined ? { order: body.order } : {}),
        ...(body.mediaSettings !== undefined
          ? { mediaSettings: toPrismaJsonValue(body.mediaSettings) }
          : {}),
        ...(body.conditions !== undefined
          ? { conditions: toPrismaJsonValue(body.conditions) }
          : {}),
        ...(body.preserveOnRevoke !== undefined ? { preserveOnRevoke: body.preserveOnRevoke } : {}),
      },
    });
    return respond.ok(updated);
  },
);
