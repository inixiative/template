/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogLens } from '#/modules/communicationLog/services/fetchCommunicationLogLens';
import { organizationReadLensCommunicationLogRoute } from '#/modules/organization/routes/organizationReadLensCommunicationLog';

export const organizationReadLensCommunicationLogController = makeController(
  organizationReadLensCommunicationLogRoute,
  async (c, respond) =>
    respond.ok(
      await fetchCommunicationLogLens(
        {
          ownerModel: 'Organization',
          organizationId: contextResource<'organization'>(c).id,
        },
        c.get('permix'),
      ),
    ),
);
