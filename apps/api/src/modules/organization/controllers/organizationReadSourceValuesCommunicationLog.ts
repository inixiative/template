/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { emailCascadeBindings } from '@template/email/render/owner';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { fetchLensSourceValues } from '#/lib/prisma/fetchLensSourceValues';
import { makeController } from '#/lib/utils/makeController';
import { ownerCommunicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';
import { organizationReadSourceValuesCommunicationLogRoute } from '#/modules/organization/routes/organizationReadSourceValuesCommunicationLog';

export const organizationReadSourceValuesCommunicationLogController = makeController(
  organizationReadSourceValuesCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchLensSourceValues(c, ownerCommunicationLogListFilterLens, {
        bindings: emailCascadeBindings(contextEmailOwner(c)),
      }),
    ),
);
