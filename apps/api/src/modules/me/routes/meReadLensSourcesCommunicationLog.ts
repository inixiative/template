/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { readLensSourcesRoute } from '#/lib/routeTemplates';
import { meReadManyCommunicationLogsRoute } from '#/modules/me/routes/meReadManyCommunicationLogs';

export const meReadLensSourcesCommunicationLogRoute = readLensSourcesRoute(
  meReadManyCommunicationLogsRoute,
);
