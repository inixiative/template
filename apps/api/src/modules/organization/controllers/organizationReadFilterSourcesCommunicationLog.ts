/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { emailCascadeBindings } from '@template/email/render/owner';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { fetchLensFilterSources } from '#/lib/prisma/fetchLensFilterSources';
import { makeController } from '#/lib/utils/makeController';
import { ownerCommunicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';
import { organizationReadFilterSourcesCommunicationLogRoute } from '#/modules/organization/routes/organizationReadFilterSourcesCommunicationLog';

export const organizationReadFilterSourcesCommunicationLogController = makeController(
  organizationReadFilterSourcesCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchLensFilterSources(c, ownerCommunicationLogListFilterLens, {
        bindings: emailCascadeBindings(contextEmailOwner(c)),
      }),
    ),
);
