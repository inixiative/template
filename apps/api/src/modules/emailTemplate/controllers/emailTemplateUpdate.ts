/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { ownerScopeOfRow } from '@template/email/render';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailTemplateUpdateRoute } from '#/modules/emailTemplate/routes/emailTemplateUpdate';
import { saveTenantEmailTemplate } from '#/modules/emailTemplate/services/saveTenantEmailTemplate';

export const emailTemplateUpdateController = makeController(
  emailTemplateUpdateRoute,
  async (c, respond) => {
    const template = contextResource<'emailTemplate'>(c);
    const body = c.req.valid('json');
    const { locale, ...owner } = ownerScopeOfRow(template);
    return respond.ok(
      await saveTenantEmailTemplate(owner, {
        slug: template.slug,
        locale,
        name: body.name ?? template.name,
        subject: body.subject ?? template.subject,
        mjml: body.mjml ?? template.mjml,
        kind: body.kind ?? template.kind,
        inheritToSpaces: body.inheritToSpaces ?? template.inheritToSpaces,
      }),
    );
  },
);
