/**
 * @atlas
 * @kind controller
 * @partOf feature:users, feature:email
 * @uses primitive:routeTemplates
 */
import { emailCascadeBindings } from '@template/email/render/owner';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { fetchLensFilterSources } from '#/lib/prisma/fetchLensFilterSources';
import { makeController } from '#/lib/utils/makeController';
import { ownerCommunicationLogListFilterLens } from '#/modules/communicationLog/schemas/communicationLogListFilterLens';
import { meReadFilterSourcesCommunicationLogRoute } from '#/modules/me/routes/meReadFilterSourcesCommunicationLog';

export const meReadFilterSourcesCommunicationLogController = makeController(
  meReadFilterSourcesCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchLensFilterSources(c, ownerCommunicationLogListFilterLens, {
        bindings: emailCascadeBindings(contextEmailOwner(c)),
      }),
    ),
);
