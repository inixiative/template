/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchEmailTemplatesAtOwner } from '#/modules/emailTemplate/services/fetchEmailTemplatesAtOwner';
import { spaceUserReadManyEmailTemplatesRoute } from '#/modules/spaceUser/routes/spaceUserReadManyEmailTemplates';

export const spaceUserReadManyEmailTemplatesController = makeController(
  spaceUserReadManyEmailTemplatesRoute,
  async (c, respond) => {
    const spaceUser = contextResource<'spaceUser'>(c);
    const owner = {
      ownerModel: 'SpaceUser' as const,
      organizationId: spaceUser.organizationId,
      spaceId: spaceUser.spaceId,
      userId: spaceUser.userId,
    };
    const { data, pagination } = await fetchEmailTemplatesAtOwner(c, owner);
    return respond.ok(data, { pagination });
  },
);
