/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { emailCascadeBindings } from '@template/email/render/owner';
import { contextEmailOwner } from '#/lib/email/contextEmailOwner';
import { fetchRouteLensSources } from '#/lib/prisma/fetchRouteLensSources';
import { makeController } from '#/lib/utils/makeController';
import { meReadLensSourcesCommunicationLogRoute } from '#/modules/me/routes/meReadLensSourcesCommunicationLog';

export const meReadLensSourcesCommunicationLogController = makeController(
  meReadLensSourcesCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchRouteLensSources(c, { bindings: emailCascadeBindings(contextEmailOwner(c)) }),
    ),
);
