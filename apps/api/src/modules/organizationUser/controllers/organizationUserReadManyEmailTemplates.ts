/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplatesAtOwner } from '#/modules/emailTemplate/services/fetchEmailTemplatesAtOwner';
import { organizationUserReadManyEmailTemplatesRoute } from '#/modules/organizationUser/routes/organizationUserReadManyEmailTemplates';

export const organizationUserReadManyEmailTemplatesController = makeController(
  organizationUserReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const organizationUser = contextResource<'organizationUser'>(c);
    const owner = {
      ownerModel: 'OrganizationUser' as const,
      organizationId: organizationUser.organizationId,
      userId: organizationUser.userId,
    };
    const { data, pagination } = await fetchEmailTemplatesAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
