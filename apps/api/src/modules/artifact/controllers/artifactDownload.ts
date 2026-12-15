/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { artifactDownloadRoute } from '#/modules/artifact/routes/artifactDownload';
import { downloadFileArtifact } from '#/modules/artifact/services/downloadFileArtifact';

export const artifactDownloadController = makeController(
  artifactDownloadRoute,
  async (c, respond) =>
    respond.ok(
      await downloadFileArtifact(
        c.get('permix'),
        contextResource<'artifact'>(c),
        c.req.valid('query'),
      ),
    ),
);
