/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailComponentsAtOwner } from '#/modules/emailComponent/services/fetchEmailComponentsAtOwner';
import { organizationReadManyEmailComponentsRoute } from '#/modules/organization/routes/organizationReadManyEmailComponents';

export const organizationReadManyEmailComponentsController = makeController(
  organizationReadManyEmailComponentsRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
    };
    const { data, pagination } = await fetchEmailComponentsAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
