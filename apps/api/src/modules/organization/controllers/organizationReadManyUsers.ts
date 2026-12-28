/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import {
  db,
  type IncludeTargetEntitlements,
  includeTargetEntitlements,
  type Prisma,
} from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadManyUsersRoute } from '#/modules/organization/routes/organizationReadManyUsers';
import { userPublicOmit } from '#/modules/user/schemas/userPublicSchema';

type UserWithOrgUsers = Prisma.UserGetPayload<{
  omit: typeof userPublicOmit;
  include: { organizationUsers: { include: IncludeTargetEntitlements } };
}>;

export const organizationReadManyUsersController = makeController(
  organizationReadManyUsersRoute,
  async (c, respond) => {
    const org = contextResource<'organization'>(c);

    const { data: users, pagination } = await paginate<typeof db.user, UserWithOrgUsers>(
      c,
      db.user,
      {
        where: { organizationUsers: { some: { organizationId: org.id } } },
        omit: userPublicOmit,
        include: {
          organizationUsers: {
            where: { organizationId: org.id },
            include: includeTargetEntitlements('OrganizationUser'),
          },
        },
      },
    );

    const data = users.map(({ organizationUsers, ...user }) => ({
      ...user,
      organizationUser: organizationUsers[0],
    }));

    return respond.ok(data, { pagination });
  },
);
