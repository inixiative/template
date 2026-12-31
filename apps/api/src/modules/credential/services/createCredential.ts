/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma, feature:auth
 */
import type { CredentialSecret } from '@inixiative/integrations/contracts';
import { db } from '@template/db';
import type { CredentialAuthenticationStatus } from '@template/db/generated/client/enums';
import { encryptField } from '@template/db/lib/encryption/fieldEncryption';
import {
  type CredentialResource,
  credentialResourceColumns,
} from '#/lib/credentials/credentialResourceColumns';

export const createCredential = async (input: {
  id?: string;
  resource: CredentialResource;
  name: string;
  method: string;
  grantedScopes?: string[];
  secret?: CredentialSecret;
  authenticationStatus?: CredentialAuthenticationStatus;
  expiresAt?: string | Date | null;
}) => {
  const { secret, expiresAt, resource, id = Bun.randomUUIDv7(), ...data } = input;
  const encrypted = secret
    ? await encryptField('credential', 'secrets', {
        id,
        resourceId: resource.resourceId,
        secrets: secret,
      })
    : {};
  return db.credential.create({
    data: {
      ...data,
      ...credentialResourceColumns(resource),
      id,
      ...encrypted,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
    },
  });
};
