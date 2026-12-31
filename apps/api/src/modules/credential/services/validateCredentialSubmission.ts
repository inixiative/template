/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { ApiError } from '@inixiative/api-client';
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import type { CredentialSecret } from '@inixiative/integrations/contracts';
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import { makeError } from '#/lib/errors';
import { claimRefreshToken } from '#/modules/credential/services/claimRefreshToken';

const acceptedMethodsForOwner = (owner: RenewalOwner): string[] =>
  'provider' in owner
    ? acceptedCredentialMethods(owner.provider)
    : (integrationFamilyDefinition(owner.integrationFamily)?.authMethods ?? []);

const ownerKeyOf = (owner: RenewalOwner | null): string => {
  if (!owner) return '';
  return 'provider' in owner ? owner.provider : owner.integrationFamily;
};

export const validateSubmittedCredentialSecret = (
  owner: RenewalOwner | null,
  method: string,
  secret: CredentialSecret,
) => {
  if (owner && !acceptedMethodsForOwner(owner).includes(method)) {
    throw makeError({ status: 400, message: 'Unsupported credential method' });
  }
  const ownerKey = ownerKeyOf(owner);
  try {
    validateCredentialSecret(method, secret, ownerKey);
  } catch (error) {
    if (error instanceof ApiError) throw makeError({ status: 400, message: error.message });
    throw error;
  }
};

export const claimSubmittedRefreshToken = async (
  credentialId: string,
  owner: RenewalOwner | null,
  secret: CredentialSecret,
) => {
  if (!owner || !secret.oauth) return;
  try {
    await claimRefreshToken(credentialId, owner, secret.oauth.refreshToken);
  } catch (error) {
    if (error instanceof ApiError) throw makeError({ status: 409, message: error.code });
    throw error;
  }
};
