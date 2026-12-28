/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses primitive:routeTemplates
 */
import { db, includeTargetEntitlements } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/paginate';
import { makeController } from '#/lib/utils/makeController';
import { spaceReadManySpaceUsersRoute } from '#/modules/space/routes/spaceReadManySpaceUsers';
import { userPublicOmit } from '#/modules/user/schemas/userPublicSchema';

export const spaceReadManySpaceUsersController = makeController(
  spaceReadManySpaceUsersRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);

    const { data, pagination } = await paginate(c, db.spaceUser, {
      where: { spaceId: space.id },
      include: { ...includeTargetEntitlements('SpaceUser'), user: { omit: userPublicOmit } },
    });

    return respond.ok(data, { pagination });
  },
);
