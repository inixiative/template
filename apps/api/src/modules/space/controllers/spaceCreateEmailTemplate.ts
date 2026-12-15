/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { createEmailTemplateAtOwner } from '#/modules/emailTemplate/services/createEmailTemplateAtOwner';
import { spaceCreateEmailTemplateRoute } from '#/modules/space/routes/spaceCreateEmailTemplate';

export const spaceCreateEmailTemplateController = makeController(
  spaceCreateEmailTemplateRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
    };
    return respond.created(
      await createEmailTemplateAtOwner(owner, c.req.valid('json'), c.get('permix')),
    );
  },
);
