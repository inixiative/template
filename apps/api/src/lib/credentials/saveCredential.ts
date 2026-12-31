/**
 * @atlas
 * @kind service
 * @partOf feature:credentials
 * @uses infrastructure:prisma
 */
import type { CredentialSecret } from '@inixiative/integrations/contracts';
import { db } from '@template/db';
import type {
  CredentialAuthenticationStatus,
  CredentialResourceModel,
} from '@template/db/generated/client/enums';
import { encryptField } from '@template/db/lib/encryption/fieldEncryption';
import { requiredPolymorphicFkColumn } from '@template/db/registries/polymorphicAxisPointsAt';

export type SaveCredentialInput = {
  replaces?: { id: string; secretVersion: number };
  resourceModel: CredentialResourceModel;
  resourceId: string;
  name: string;
  method: string;
  secret: CredentialSecret;
  grantedScopes?: string[];
  expiresAt?: string | Date | null;
  authenticationStatus?: CredentialAuthenticationStatus;
};

export const saveCredential = async ({
  replaces,
  resourceModel,
  resourceId,
  secret,
  expiresAt,
  authenticationStatus = 'unverified',
  ...data
}: SaveCredentialInput) => {
  const id = replaces?.id ?? Bun.randomUUIDv7();
  const values = {
    ...data,
    ...(await encryptField('credential', 'secrets', { id, resourceId, secrets: secret })),
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    authenticationStatus,
  };
  if (replaces)
    return db.credential.update({
      where: replaces,
      data: { ...values, secretVersion: { increment: 1 } },
    });
  return db.credential.create({
    data: {
      ...values,
      id,
      resourceModel,
      resourceId,
      [requiredPolymorphicFkColumn('Credential', 'resourceModel', resourceModel)]: resourceId,
    },
  });
};
