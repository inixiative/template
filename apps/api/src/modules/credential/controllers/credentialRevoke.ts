/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { credentialRevokeRoute } from '#/modules/credential/routes/credentialRevoke';

export const credentialRevokeController = makeController(
  credentialRevokeRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    const { id } = contextResource<'credential'>(c);
    const revoked = await db.credential.update({ where: { id }, data: { deletedAt: new Date() } });
    return respond.ok(revoked);
  },
);
