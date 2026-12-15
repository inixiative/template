/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';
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
    const data = await saveEmailTemplateAtOwner(
      owner,
      c.req.valid('json'),
      c.get('permix'),
      'create',
    );
    return respond.created(data);
  },
);
