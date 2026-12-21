/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplatesAtOwner } from '#/modules/emailTemplate/services/fetchEmailTemplatesAtOwner';
import { organizationReadManyEmailTemplatesRoute } from '#/modules/organization/routes/organizationReadManyEmailTemplates';

export const organizationReadManyEmailTemplatesController = makeController(
  organizationReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
    };
    const { data, pagination } = await fetchEmailTemplatesAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
