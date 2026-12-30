/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailComponentsAtOwner } from '#/modules/emailComponent/services/fetchEmailComponentsAtOwner';
import { organizationUserReadManyEmailComponentsRoute } from '#/modules/organizationUser/routes/organizationUserReadManyEmailComponents';

export const organizationUserReadManyEmailComponentsController = makeController(
  organizationUserReadManyEmailComponentsRoute,
  async (c, respond) => {
    const organizationUser = contextResource<'organizationUser'>(c);
    const owner = {
      ownerModel: 'OrganizationUser' as const,
      organizationId: organizationUser.organizationId,
      userId: organizationUser.userId,
    };
    const { data, pagination } = await fetchEmailComponentsAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
