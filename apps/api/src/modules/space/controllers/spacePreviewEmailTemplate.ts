/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { spacePreviewEmailTemplateRoute } from '#/modules/space/routes/spacePreviewEmailTemplate';

export const spacePreviewEmailTemplateController = makeController(
  spacePreviewEmailTemplateRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    const owner = {
      ownerModel: 'Space' as const,
      organizationId: space.organizationId,
      spaceId: space.id,
    };
    const data = await emailTemplatePreview({
      ...c.req.valid('json'),
      ...owner,
    });
    return respond.ok(data);
  },
);
