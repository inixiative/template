/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { ownerScopeOfRow } from '@template/email/render/owner';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { emailComponentUpdateRoute } from '#/modules/emailComponent/routes/emailComponentUpdate';
import { saveEmailComponentAtOwner } from '#/modules/emailComponent/services/saveEmailComponentAtOwner';

export const emailComponentUpdateController = makeController(
  emailComponentUpdateRoute,
  async (c, respond) => {
    const component = contextResource<'emailComponent'>(c);
    const body = c.req.valid('json');
    const data = await saveEmailComponentAtOwner(
      ownerScopeOfRow(component),
      {
        slug: component.slug,
        locale: component.locale,
        mjml: body.mjml ?? component.mjml,
        inheritToSpaces: body.inheritToSpaces ?? component.inheritToSpaces,
      },
      c.get('permix'),
      'update',
    );
    return respond.ok(data);
  },
);
