/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { resourceBindingDownloadRoute } from '#/modules/resourceBinding/routes/resourceBindingDownload';
import { downloadResourceBinding } from '#/modules/resourceBinding/services/downloadResourceBinding';

export const resourceBindingDownloadController = makeController(
  resourceBindingDownloadRoute,
  async (c, respond) =>
    respond.ok(
      await downloadResourceBinding(contextResource<'resourceBinding'>(c), c.req.valid('query')),
    ),
);
