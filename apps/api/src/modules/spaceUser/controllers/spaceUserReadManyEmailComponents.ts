/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailComponentsAtOwner } from '#/modules/emailComponent/services/fetchEmailComponentsAtOwner';
import { spaceUserReadManyEmailComponentsRoute } from '#/modules/spaceUser/routes/spaceUserReadManyEmailComponents';

export const spaceUserReadManyEmailComponentsController = makeController(
  spaceUserReadManyEmailComponentsRoute,
  async (c, respond) => {
    const spaceUser = contextResource<'spaceUser'>(c);
    const owner = {
      ownerModel: 'SpaceUser' as const,
      organizationId: spaceUser.organizationId,
      spaceId: spaceUser.spaceId,
      userId: spaceUser.userId,
    };
    const { data, pagination } = await fetchEmailComponentsAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
