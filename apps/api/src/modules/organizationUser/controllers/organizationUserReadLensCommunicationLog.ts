/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogLens } from '#/modules/communicationLog/services/fetchCommunicationLogLens';
import { organizationUserReadLensCommunicationLogRoute } from '#/modules/organizationUser/routes/organizationUserReadLensCommunicationLog';

export const organizationUserReadLensCommunicationLogController = makeController(
  organizationUserReadLensCommunicationLogRoute,
  async (c, respond) => {
    const organizationUser = contextResource<'organizationUser'>(c);
    return respond.ok(
      await fetchCommunicationLogLens(
        {
          ownerModel: 'OrganizationUser',
          organizationId: organizationUser.organizationId,
          userId: organizationUser.userId,
        },
        c.get('permix'),
      ),
    );
  },
);
