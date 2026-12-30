/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { fetchEmailTemplateLens } from '@template/email/registry';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { makeController } from '#/lib/utils/makeController';
import { organizationUserReadLensEmailTemplateRoute } from '#/modules/organizationUser/routes/organizationUserReadLensEmailTemplate';

export const organizationUserReadLensEmailTemplateController = makeController(
  organizationUserReadLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const data = await fetchEmailTemplateLens(slug, { ...contextEmailOwner(c), locale });
    return respond.ok(data);
  },
);
