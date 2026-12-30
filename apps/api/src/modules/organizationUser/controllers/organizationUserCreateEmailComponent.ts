/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';
import { organizationUserCreateEmailComponentRoute } from '#/modules/organizationUser/routes/organizationUserCreateEmailComponent';

export const organizationUserCreateEmailComponentController = makeController(
  organizationUserCreateEmailComponentRoute,
  async (c, respond) => {
    const organizationUser = contextResource<'organizationUser'>(c);
    const owner = {
      ownerModel: 'OrganizationUser' as const,
      organizationId: organizationUser.organizationId,
      userId: organizationUser.userId,
    };
    const data = await saveEmailComponentAtOwner(
      owner,
      c.req.valid('json'),
      c.get('permix'),
      'create',
    );
    return respond.created(data);
  },
);
