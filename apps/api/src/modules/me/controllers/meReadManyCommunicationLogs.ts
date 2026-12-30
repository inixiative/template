/**
 * @atlas
 * @kind controller
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { makeController } from '#/lib/utils/makeController';
import { fetchCommunicationLogsAtSender } from '#/modules/communicationLog/services/fetchCommunicationLogsAtSender';
import { meReadManyCommunicationLogsRoute } from '#/modules/me/routes/meReadManyCommunicationLogs';

export const meReadManyCommunicationLogsController = makeController(
  meReadManyCommunicationLogsRoute,
  async (c, respond) => {
    const { data, pagination } = await fetchCommunicationLogsAtSender(c);
    return respond.ok(data, { pagination });
  },
);
