/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { Credential } from '@template/db/generated/client/client';

// why: only a clean, expired or retryable credential; a terminal error (an uncertain rotation) must stand.
export const markCredentialConnected = async (
  credential: Pick<
    Credential,
    'id' | 'secretVersion' | 'authenticationStatus' | 'authenticationError'
  >,
  unchangedSince?: Date,
) => {
  if (
    credential.authenticationStatus === 'connected' &&
    (!credential.authenticationError ||
      credential.authenticationError === 'renewal_temporarily_unavailable')
  )
    return;
  await db.credential.updateManyAndReturn({
    where: {
      id: credential.id,
      secretVersion: credential.secretVersion,
      renewalId: null,
      ...(unchangedSince && { updatedAt: { lte: unchangedSince } }),
      OR: [
        { authenticationError: null },
        { authenticationError: 'provider_authentication_expired' },
        { authenticationError: 'renewal_temporarily_unavailable' },
      ],
    },
    data: {
      authenticationStatus: 'connected',
      ...(credential.authenticationError === 'renewal_temporarily_unavailable'
        ? {}
        : { authenticationError: null }),
    },
  });
};
