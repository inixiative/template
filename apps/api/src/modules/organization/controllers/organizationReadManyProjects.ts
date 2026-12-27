/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy
 * @uses feature:project
 */
import { db } from '@template/db';
import { paginate } from '#/lib/paginate';
import { fetchSubmodelAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import { makeController } from '#/lib/utils/makeController';
import { organizationReadManyProjectsRoute } from '#/modules/organization/routes/organizationReadManyProjects';

export const organizationReadManyProjectsController = makeController(
  organizationReadManyProjectsRoute,
  async (c, respond) => {
    const where = await fetchSubmodelAdmittedRecordsWhere(c);
    const { data, pagination } = await paginate(c, db.project, { where });
    return respond.ok(data, { pagination });
  },
);
