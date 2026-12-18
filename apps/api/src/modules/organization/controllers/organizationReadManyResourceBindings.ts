/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadManyResourceBindingsRoute } from '#/modules/organization/routes/organizationReadManyResourceBindings';
import { accessibleResourceBindingsWhere } from '#/modules/resourceBinding/queries/accessibleResourceBindingsWhere';

export const organizationReadManyResourceBindingsController = makeController(
  organizationReadManyResourceBindingsRoute,
  async (c, respond) => {
    const db = c.get('db');
    const { data, pagination } = await paginate(c, db.resourceBinding, {
      where: await accessibleResourceBindingsWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
