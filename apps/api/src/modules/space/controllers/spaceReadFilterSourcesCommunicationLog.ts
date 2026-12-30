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
import { spaceReadFilterSourcesCommunicationLogRoute } from '#/modules/space/routes/spaceReadFilterSourcesCommunicationLog';

export const spaceReadFilterSourcesCommunicationLogController = makeController(
  spaceReadFilterSourcesCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchLensFilterSources(c, ownerCommunicationLogListFilterLens, {
        bindings: emailCascadeBindings(contextEmailOwner(c)),
      }),
    ),
);
