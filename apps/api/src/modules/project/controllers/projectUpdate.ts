/**
 * @atlas
 * @kind controller
 * @partOf feature:project
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { projectUpdateRoute } from '#/modules/project/routes/projectUpdate';

export const projectUpdateController = makeController(projectUpdateRoute, async (c, respond) => {
  const project = contextResource<'project'>(c);
  const updated = await db.project.update({ where: { id: project.id }, data: c.req.valid('json') });
  return respond.ok(updated);
});
