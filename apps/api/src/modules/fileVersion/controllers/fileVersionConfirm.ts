/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates
 */
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { fileVersionConfirmRoute } from '#/modules/fileVersion/routes/fileVersionConfirm';
import { confirmFileVersion } from '#/modules/fileVersion/services/confirmFileVersion';

export const fileVersionConfirmController = makeController(
  fileVersionConfirmRoute,
  async (c, respond) =>
    respond.ok(
      await confirmFileVersion(
        c.get('permix'),
        contextResource<'fileVersion'>(c),
        c.req.valid('json') ?? {},
      ),
    ),
);
