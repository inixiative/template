/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { artifactConfirmFileVersionRoute } from '#/modules/artifact/routes/artifactConfirmFileVersion';
import { confirmFileVersion } from '#/modules/artifact/services/confirmFileVersion';

export const artifactConfirmFileVersionController = makeController(
  artifactConfirmFileVersionRoute,
  async (c, respond) =>
    respond.ok(
      await confirmFileVersion(
        c.get('permix'),
        contextResource<'artifact'>(c),
        c.req.valid('json'),
      ),
    ),
);
