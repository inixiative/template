/**
 * @atlas
 * @kind controller
 * @partOf feature:users
 * @uses primitive:routeTemplates, infrastructure:prisma, feature:tenancy
 */
import {
  type IncludeTargetEntitlements,
  includeTargetEntitlements,
  type Prisma,
} from '@template/db';
import { actingUser } from '#/lib/context/actingUser';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { meReadManySpacesRoute } from '#/modules/me/routes/meReadManySpaces';

type SpaceWithUsers = Prisma.SpaceGetPayload<{
  include: {
    organization: true;
    spaceUsers: {
      include: IncludeTargetEntitlements & {
        organizationUser: { include: IncludeTargetEntitlements };
      };
    };
  };
}>;

export const meReadManySpacesController = makeController(
  meReadManySpacesRoute,
  async (c, respond) => {
    const user = actingUser(c)!;
    const db = c.get('db');

    const { data: spaces, pagination } = await paginate<typeof db.space, SpaceWithUsers>(
      c,
      db.space,
      {
        where: {
          spaceUsers: { some: { userId: user.id } },
        },
        include: {
          organization: true,
          spaceUsers: {
            where: { userId: user.id },
            include: {
              ...includeTargetEntitlements('SpaceUser'),
              organizationUser: { include: includeTargetEntitlements('OrganizationUser') },
            },
          },
        },
      },
    );

    const data = spaces.map(({ spaceUsers: [{ organizationUser, ...spaceUser }], ...space }) => ({
      ...space,
      spaceUser,
      organizationUser,
    }));

    return respond.ok(data, { pagination });
  },
);
