/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { artifactCreateFileVersionRoute } from '#/modules/artifact/routes/artifactCreateFileVersion';
import { createFileVersion } from '#/modules/fileVersion/services/createFileVersion';

export const artifactCreateFileVersionController = makeController(
  artifactCreateFileVersionRoute,
  async (c, respond) =>
    respond.created(
      await createFileVersion(c.get('permix'), contextResource<'artifact'>(c), c.req.valid('json')),
    ),
);
