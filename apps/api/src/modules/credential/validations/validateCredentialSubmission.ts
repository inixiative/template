/**
 * @atlas
 * @kind validator
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import { ApiError } from '@inixiative/api-client';
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import type { CredentialSecret } from '@inixiative/integrations/contracts';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import type { Credential } from '@template/db/generated/client/client';
import { fetchCredentialOwner } from '#/lib/credentials/fetchCredentialOwner';

export const validateCredentialSubmission = async (
  resource: Pick<Credential, 'resourceModel' | 'resourceId'>,
  method: string,
  secret: CredentialSecret,
) => {
  const owner = await fetchCredentialOwner(resource);
  const provider = owner && 'provider' in owner ? owner.provider : null;
  if (provider && !acceptedCredentialMethods(provider).some((accepted) => accepted === method))
    throw new ApiError('Unsupported credential method', 400);
  validateCredentialSecret(method, secret, provider ?? '');
};
