/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { makeController } from '#/lib/utils/makeController';
import { credentialRevokeRoute } from '#/modules/credential/routes/credentialRevoke';

export const credentialRevokeController = makeController(
  credentialRevokeRoute,
  async (c, respond) => {
    const credential = contextResource<'credential'>(c);
    c.header('Cache-Control', 'no-store');
    const revoked = await db.txn(async () => {
      await db.findForUpdate(credential.resourceModel, { id: credential.resourceId });
      return await db.credential.update({
        where: { id: credential.id },
        data: { deletedAt: new Date() },
      });
    });
    return respond.ok(redactCredential(revoked));
  },
);
