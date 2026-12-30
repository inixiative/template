/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { readLensSourcesRoute } from '#/lib/routeTemplates';
import { organizationUserReadManyCommunicationLogsRoute } from '#/modules/organizationUser/routes/organizationUserReadManyCommunicationLogs';

export const organizationUserReadLensSourcesCommunicationLogRoute = readLensSourcesRoute(
  organizationUserReadManyCommunicationLogsRoute,
);
