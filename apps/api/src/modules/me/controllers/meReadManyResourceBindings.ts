/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { db } from '@template/db';
import { paginate } from '#/lib/paginate';
import { fetchSubmodelAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { makeController } from '#/lib/utils/makeController';
import { meReadManyResourceBindingsRoute } from '#/modules/me/routes/meReadManyResourceBindings';
import { includeResourceBinding } from '#/modules/resourceBinding/queries/resourceBindingIncludes';

export const meReadManyResourceBindingsController = makeController(
  meReadManyResourceBindingsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.resourceBinding, {
      where: await fetchSubmodelAdmittedRecordsWhere(c),
      include: includeResourceBinding,
    });
    return respond.ok(data, { pagination });
  },
);
