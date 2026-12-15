/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { revertFileVersion } from '#/modules/artifact/services/revertFileVersion';
import { fileVersionRevertRoute } from '#/modules/fileVersion/routes/fileVersionRevert';

export const fileVersionRevertController = makeController(
  fileVersionRevertRoute,
  async (c, respond) =>
    respond.ok(
      await revertFileVersion(
        c.get('permix'),
        contextResource<'fileVersion'>(c),
        c.req.valid('json') ?? {},
      ),
    ),
);
