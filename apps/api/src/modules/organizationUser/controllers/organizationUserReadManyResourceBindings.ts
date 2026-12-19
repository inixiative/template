/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:files
 * @uses primitive:routeTemplates, infrastructure:prisma
 */
import { fetchSubmodelAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { organizationUserReadManyResourceBindingsRoute } from '#/modules/organizationUser/routes/organizationUserReadManyResourceBindings';

export const organizationUserReadManyResourceBindingsController = makeController(
  organizationUserReadManyResourceBindingsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, c.get('db').resourceBinding, {
      where: await fetchSubmodelAdmittedRecordsWhere(c),
    });
    return respond.ok(data, { pagination });
  },
);
