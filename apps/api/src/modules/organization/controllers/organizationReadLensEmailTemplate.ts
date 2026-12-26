/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { fetchEmailTemplateLens } from '@template/email/registry';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadLensEmailTemplateRoute } from '#/modules/organization/routes/organizationReadLensEmailTemplate';

export const organizationReadLensEmailTemplateController = makeController(
  organizationReadLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const data = await fetchEmailTemplateLens(slug, {
      ownerModel: 'Organization',
      organizationId: contextResource<'organization'>(c).id,
      locale,
    });
    return respond.ok(data);
  },
);
