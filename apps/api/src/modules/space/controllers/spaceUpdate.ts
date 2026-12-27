/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { emitAppEvent } from '#/appEvents/emit';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { spaceUpdateRoute } from '#/modules/space/routes/spaceUpdate';

export const spaceUpdateController = makeController(spaceUpdateRoute, async (c, respond) => {
  const space = contextResource<'space'>(c);
  const body = c.req.valid('json');

  const updated = await db.space.update({
    where: { id: space.id },
    data: body,
  });

  await emitAppEvent('space.updated', { space: updated });

  return respond.ok(updated);
});
