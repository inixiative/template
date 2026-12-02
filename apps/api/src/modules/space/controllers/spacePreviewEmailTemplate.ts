/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailOwnerOfSpace } from '#/modules/emailTemplate/services/emailOwnerOfSpace';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { spacePreviewEmailTemplateRoute } from '#/modules/space/routes/spacePreviewEmailTemplate';

export const spacePreviewEmailTemplateController = makeController(
  spacePreviewEmailTemplateRoute,
  async (c, respond) => {
    return respond.ok(
      await emailTemplatePreview({
        ...c.req.valid('json'),
        ...emailOwnerOfSpace(contextResource<'space'>(c)),
      }),
    );
  },
);
