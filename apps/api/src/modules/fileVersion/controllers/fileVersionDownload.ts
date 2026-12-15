/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fileVersionDownloadRoute } from '#/modules/fileVersion/routes/fileVersionDownload';
import { downloadFileVersion } from '#/modules/fileVersion/services/downloadFile';

export const fileVersionDownloadController = makeController(
  fileVersionDownloadRoute,
  async (c, respond) =>
    respond.ok(
      await downloadFileVersion(
        c.get('permix'),
        contextResource<'fileVersion'>(c),
        c.req.valid('query'),
      ),
    ),
);
