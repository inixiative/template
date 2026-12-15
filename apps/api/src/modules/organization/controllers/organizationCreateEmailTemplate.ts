/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';
import { organizationCreateEmailTemplateRoute } from '#/modules/organization/routes/organizationCreateEmailTemplate';

export const organizationCreateEmailTemplateController = makeController(
  organizationCreateEmailTemplateRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
    };
    const data = await saveEmailTemplateAtOwner(
      owner,
      c.req.valid('json'),
      c.get('permix'),
      'create',
    );
    return respond.created(data);
  },
);
