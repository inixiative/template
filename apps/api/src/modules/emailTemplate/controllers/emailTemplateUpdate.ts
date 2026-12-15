/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { ownerScopeOfRow } from '@template/email/render/owner';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateUpdateRoute } from '#/modules/emailTemplate/routes/emailTemplateUpdate';
import { saveEmailTemplateAtOwner } from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';

export const emailTemplateUpdateController = makeController(
  emailTemplateUpdateRoute,
  async (c, respond) => {
    const template = contextResource<'emailTemplate'>(c);
    const body = c.req.valid('json');
    return respond.ok(
      await saveEmailTemplateAtOwner(
        ownerScopeOfRow(template),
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
        'update',
      ),
    );
  },
);
