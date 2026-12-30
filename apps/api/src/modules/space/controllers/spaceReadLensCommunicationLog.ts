/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogLens } from '#/modules/communicationLog/services/fetchCommunicationLogLens';
import { spaceReadLensCommunicationLogRoute } from '#/modules/space/routes/spaceReadLensCommunicationLog';

export const spaceReadLensCommunicationLogController = makeController(
  spaceReadLensCommunicationLogRoute,
  async (c, respond) => {
    const space = contextResource<'space'>(c);
    return respond.ok(
      await fetchCommunicationLogLens(
        {
          ownerModel: 'Space',
          organizationId: space.organizationId,
          spaceId: space.id,
        },
        c.get('permix'),
      ),
    );
  },
);
