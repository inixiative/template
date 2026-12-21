/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplatesAtOwner } from '#/modules/emailTemplate/services/fetchEmailTemplatesAtOwner';
import { spaceReadManyEmailTemplatesRoute } from '#/modules/space/routes/spaceReadManyEmailTemplates';

export const spaceReadManyEmailTemplatesController = makeController(
  spaceReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
    };
    const { data, pagination } = await fetchEmailTemplatesAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
