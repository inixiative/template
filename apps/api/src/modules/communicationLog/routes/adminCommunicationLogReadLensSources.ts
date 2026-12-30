/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { readLensSourcesRoute } from '#/lib/routeTemplates';
import { adminCommunicationLogReadManyRoute } from '#/modules/communicationLog/routes/adminCommunicationLogReadMany';

export const adminCommunicationLogReadLensSourcesRoute = readLensSourcesRoute(
  adminCommunicationLogReadManyRoute,
);
