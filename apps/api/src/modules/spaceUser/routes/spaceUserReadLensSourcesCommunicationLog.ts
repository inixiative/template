/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { readLensSourcesRoute } from '#/lib/routeTemplates';
import { spaceUserReadManyCommunicationLogsRoute } from '#/modules/spaceUser/routes/spaceUserReadManyCommunicationLogs';

export const spaceUserReadLensSourcesCommunicationLogRoute = readLensSourcesRoute(
  spaceUserReadManyCommunicationLogsRoute,
);
