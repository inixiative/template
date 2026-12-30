/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogLens } from '#/modules/communicationLog/services/fetchCommunicationLogLens';
import { spaceUserReadLensCommunicationLogRoute } from '#/modules/spaceUser/routes/spaceUserReadLensCommunicationLog';

export const spaceUserReadLensCommunicationLogController = makeController(
  spaceUserReadLensCommunicationLogRoute,
  async (c, respond) => {
    const spaceUser = contextResource<'spaceUser'>(c);
    return respond.ok(
      await fetchCommunicationLogLens(
        {
          ownerModel: 'SpaceUser',
          organizationId: spaceUser.organizationId,
          spaceId: spaceUser.spaceId,
          userId: spaceUser.userId,
        },
        c.get('permix'),
      ),
    );
  },
);
