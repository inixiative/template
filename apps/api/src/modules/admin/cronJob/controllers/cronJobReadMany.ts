/**
 * @atlas
 * @kind controller
 * @partOf feature:cronJob, superadmin
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { makeController } from '#/lib/utils/makeController';
import { cronJobReadManyRoute } from '#/modules/admin/cronJob/routes/cronJobReadMany';

export const cronJobReadManyController = makeController(
  cronJobReadManyRoute,
  async (_c, respond) => {
    const cronJobs = await db.cronJob.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return respond.ok(cronJobs);
  },
);
