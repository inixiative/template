/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { emailCascadeBindings } from '@template/email/render/owner';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { fetchRouteLensSources } from '#/lib/prisma/fetchRouteLensSources';
import { makeController } from '#/lib/utils/makeController';
import { spaceUserReadLensSourcesCommunicationLogRoute } from '#/modules/spaceUser/routes/spaceUserReadLensSourcesCommunicationLog';

export const spaceUserReadLensSourcesCommunicationLogController = makeController(
  spaceUserReadLensSourcesCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchRouteLensSources(c, { bindings: emailCascadeBindings(contextEmailOwner(c)) }),
    ),
);
