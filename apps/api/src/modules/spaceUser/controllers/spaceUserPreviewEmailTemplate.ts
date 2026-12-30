/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { spaceUserPreviewEmailTemplateRoute } from '#/modules/spaceUser/routes/spaceUserPreviewEmailTemplate';

export const spaceUserPreviewEmailTemplateController = makeController(
  spaceUserPreviewEmailTemplateRoute,
  async (c, respond) => {
    const spaceUser = contextResource<'spaceUser'>(c);
    const owner = {
      ownerModel: 'SpaceUser' as const,
      organizationId: spaceUser.organizationId,
      spaceId: spaceUser.spaceId,
      userId: spaceUser.userId,
    };
    const data = await emailTemplatePreview({
      ...c.req.valid('json'),
      ...owner,
    });
    return respond.ok(data);
  },
);
