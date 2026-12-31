/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { createHash } from 'node:crypto';
import { ApiError } from '@inixiative/api-client';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { db } from '@template/db';

const refreshTokenNamespace = (owner: RenewalOwner) =>
  'integrationFamily' in owner
    ? owner.integrationFamily
    : (findProvider(owner.provider)?.integrationFamily ?? owner.provider);

export const claimRefreshToken = async (
  credentialId: string,
  owner: RenewalOwner,
  refreshToken: string,
) => {
  const hash = createHash('sha256')
    .update(`${refreshTokenNamespace(owner)}\0${refreshToken}`)
    .digest('hex');
  const claimed = await db.credentialRefreshToken.upsert({
    where: { hash },
    create: { hash, credentialId },
    update: {},
  });
  if (claimed.credentialId !== credentialId) throw new ApiError('refresh_token_conflict', 409);
};
