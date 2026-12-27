/**
 * @atlas
 * @kind controller
 * @partOf feature:cronJob, superadmin
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { cronJobUpdateRoute } from '#/modules/admin/cronJob/routes/cronJobUpdate';

export const cronJobUpdateController = makeController(cronJobUpdateRoute, async (c, respond) => {
  const cronJob = contextResource<'cronJob'>(c);
  const body = c.req.valid('json');

  const updated = await db.cronJob.update({
    where: { id: cronJob.id },
    data: body,
  });

  return respond.ok(updated);
});
