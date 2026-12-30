/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';
import { organizationUserCreateEmailTemplateRoute } from '#/modules/organizationUser/routes/organizationUserCreateEmailTemplate';

export const organizationUserCreateEmailTemplateController = makeController(
  organizationUserCreateEmailTemplateRoute,
  async (c, respond) => {
    const organizationUser = contextResource<'organizationUser'>(c);
    const owner = {
      ownerModel: 'OrganizationUser' as const,
      organizationId: organizationUser.organizationId,
      userId: organizationUser.userId,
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
