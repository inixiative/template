/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { readLensSourcesRoute } from '#/lib/routeTemplates';
import { organizationReadManyCommunicationLogsRoute } from '#/modules/organization/routes/organizationReadManyCommunicationLogs';

export const organizationReadLensSourcesCommunicationLogRoute = readLensSourcesRoute(
  organizationReadManyCommunicationLogsRoute,
);
