/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { artifactRevertFileVersionRoute } from '#/modules/artifact/routes/artifactRevertFileVersion';
import { revertFileVersion } from '#/modules/artifact/services/revertFileVersion';

export const artifactRevertFileVersionController = makeController(
  artifactRevertFileVersionRoute,
  async (c, respond) =>
    respond.ok(
      await revertFileVersion(c.get('permix'), contextResource<'artifact'>(c), c.req.valid('json')),
    ),
);
