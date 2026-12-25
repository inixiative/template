/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailComponentsAtOwner } from '#/modules/emailComponent/services/fetchEmailComponentsAtOwner';
import { spaceReadManyEmailComponentsRoute } from '#/modules/space/routes/spaceReadManyEmailComponents';

export const spaceReadManyEmailComponentsController = makeController(
  spaceReadManyEmailComponentsRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
    };
    const { data, pagination } = await fetchEmailComponentsAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
