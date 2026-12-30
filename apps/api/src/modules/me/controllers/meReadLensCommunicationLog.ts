/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { actingUser } from '#/lib/context/actingUser';
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogLens } from '#/modules/communicationLog/services/fetchCommunicationLogLens';
import { meReadLensCommunicationLogRoute } from '#/modules/me/routes/meReadLensCommunicationLog';

export const meReadLensCommunicationLogController = makeController(
  meReadLensCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchCommunicationLogLens(
        { ownerModel: 'User', userId: actingUser(c)!.id },
        c.get('permix'),
      ),
    ),
);
