/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { downloadFileVersion } from '#/modules/artifact/services/downloadFile';
import { fileVersionDownloadRoute } from '#/modules/fileVersion/routes/fileVersionDownload';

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
