/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma, feature:auth
 */
import type { CredentialSecret } from '@inixiative/integrations/contracts';
import { db, type Prisma } from '@template/db';
import type { Credential } from '@template/db/generated/client/client';
import { encryptField } from '@template/db/lib/encryption/fieldEncryption';

export const replaceCredentialSecret = async (
  current: Pick<Credential, 'id' | 'resourceId'>,
  secret: CredentialSecret,
  expiresAt?: string | Date | null,
  data: Prisma.CredentialUpdateInput = {},
) => {
  const encrypted = await encryptField('credential', 'secrets', {
    id: current.id,
    resourceId: current.resourceId,
    secrets: secret,
  });
  return db.credential.update({
    where: { id: current.id },
    data: {
      ...data,
      ...encrypted,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      secretVersion: { increment: 1 },
      authenticationStatus: 'unverified',
      renewalId: null,
      renewalLeaseExpiresAt: null,
      authenticationError: null,
      renewalRetryAt: null,
      unknownRenewalOutcomes: 0,
    },
  });
};
