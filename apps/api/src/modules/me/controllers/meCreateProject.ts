/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses feature:project
 */
import { db } from '@template/db';
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { meCreateProjectRoute } from '#/modules/me/routes/meCreateProject';

export const meCreateProjectController = makeController(
  meCreateProjectRoute,
  async (c, respond) => {
    const user = actingUser(c)!;
    const project = await db.project.create({
      data: { ...c.req.valid('json'), ownerModel: 'User', userId: user.id },
    });
    return respond.created(project);
  },
);
