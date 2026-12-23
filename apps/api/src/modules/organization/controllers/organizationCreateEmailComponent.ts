/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';
import { organizationCreateEmailComponentRoute } from '#/modules/organization/routes/organizationCreateEmailComponent';

export const organizationCreateEmailComponentController = makeController(
  organizationCreateEmailComponentRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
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
