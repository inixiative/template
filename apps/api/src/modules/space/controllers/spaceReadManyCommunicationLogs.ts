/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogsAtSender } from '#/modules/communicationLog/services/fetchCommunicationLogsAtSender';
import { spaceReadManyCommunicationLogsRoute } from '#/modules/space/routes/spaceReadManyCommunicationLogs';

export const spaceReadManyCommunicationLogsController = makeController(
  spaceReadManyCommunicationLogsRoute,
  async (c, respond) => {
    const { data, pagination } = await fetchCommunicationLogsAtSender(c);
    return respond.ok(data, { pagination });
  },
);
