/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import { fetchIntegrationCredential } from '#/lib/credentials/fetchIntegrationCredential';

export const markCredentialNeedsAuthentication = async (
  integrationId: string,
  authenticationError: string,
) =>
  await db.txn(async () => {
    const credential = await fetchIntegrationCredential(integrationId);
    if (!credential) return false;
    await db.findForUpdate(credential.resourceModel, { id: credential.resourceId });
    await db.credential.update({
      where: { id: credential.id },
      data: {
        authenticationStatus: 'needsAuthentication',
        authenticationError,
        renewalId: null,
        renewalLeaseExpiresAt: null,
        renewalRetryAt: null,
      },
    });
    return true;
  });
