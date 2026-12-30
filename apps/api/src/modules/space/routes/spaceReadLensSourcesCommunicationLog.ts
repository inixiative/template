/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { readLensSourcesRoute } from '#/lib/routeTemplates';
import { spaceReadManyCommunicationLogsRoute } from '#/modules/space/routes/spaceReadManyCommunicationLogs';

export const spaceReadLensSourcesCommunicationLogRoute = readLensSourcesRoute(
  spaceReadManyCommunicationLogsRoute,
);
