/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */

import { fetchEmailTemplateLens } from '@template/email/registry';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { spaceReadLensEmailTemplateRoute } from '#/modules/space/routes/spaceReadLensEmailTemplate';

export const spaceReadLensEmailTemplateController = makeController(
  spaceReadLensEmailTemplateRoute,
  async (c, respond) => {
    const { slug, locale } = c.req.valid('query');
    const space = contextResource<'space'>(c);
    const data = await fetchEmailTemplateLens(slug, {
      ownerModel: 'Space',
      organizationId: space.organizationId,
      spaceId: space.id,
      locale,
    });
    return respond.ok(data);
  },
);
