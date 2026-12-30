/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { db } from '@template/db';
import { emailCascadeBindings } from '@template/email/render/owner';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { paginate } from '#/lib/paginate';
import { submodelOwnerWhere } from '#/lib/prisma/submodelOwnerWhere';
import { makeController } from '#/lib/utils/makeController';
import { COMMUNICATION_LOG_READ_OMIT } from '#/modules/communicationLog/schemas/communicationLogReadResponseSchema';
import { organizationUserReadManyCommunicationLogsRoute } from '#/modules/organizationUser/routes/organizationUserReadManyCommunicationLogs';

export const organizationUserReadManyCommunicationLogsController = makeController(
  organizationUserReadManyCommunicationLogsRoute,
  async (c, respond) => {
    const { data, pagination } = await paginate(c, db.communicationLog, {
      where: submodelOwnerWhere(c),
      bindings: emailCascadeBindings(contextEmailOwner(c)),
      omit: COMMUNICATION_LOG_READ_OMIT,
    });
    return respond.ok(data, { pagination });
  },
);
