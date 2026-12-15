/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import type { EmailOwnerRef } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateUpdateRoute } from '#/modules/emailTemplate/routes/emailTemplateUpdate';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';

export const emailTemplateUpdateController = makeController(
  emailTemplateUpdateRoute,
  async (c, respond) => {
    const template = contextResource<'emailTemplate'>(c);
    const body = c.req.valid('json');
    const owner: EmailOwnerRef = {
      ownerModel: template.ownerModel,
      organizationId: template.organizationId ?? undefined,
      spaceId: template.spaceId ?? undefined,
      userId: template.userId ?? undefined,
    };
    return respond.ok(
      await saveEmailTemplateAtOwner(
        owner,
        {
          slug: template.slug,
          locale: template.locale,
          name: body.name ?? template.name,
          subject: body.subject ?? template.subject,
          mjml: body.mjml ?? template.mjml,
          kind: body.kind ?? template.kind,
          inheritToSpaces: body.inheritToSpaces ?? template.inheritToSpaces,
        },
        c.get('permix'),
      ),
    );
  },
);
