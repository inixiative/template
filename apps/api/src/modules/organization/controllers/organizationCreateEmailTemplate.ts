/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { createEmailTemplateAtOwner } from '#/modules/emailTemplate/services/createEmailTemplateAtOwner';
import { organizationCreateEmailTemplateRoute } from '#/modules/organization/routes/organizationCreateEmailTemplate';

export const organizationCreateEmailTemplateController = makeController(
  organizationCreateEmailTemplateRoute,
  async (c, respond) => {
    const owner = {
      ownerModel: 'Organization' as const,
      organizationId: contextResource<'organization'>(c).id,
    };
    return respond.created(
      await createEmailTemplateAtOwner(owner, c.req.valid('json'), c.get('permix')),
    );
  },
);
