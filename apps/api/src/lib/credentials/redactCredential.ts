/**
 * @atlas
 * @kind utils
 * @partOf feature:credentials
 * @uses none
 */
import type { Credential } from '@template/db/generated/client/client';
import { omit } from 'es-toolkit';

export const redactCredential = (credential: Credential) =>
  omit(credential, ['encryptedSecrets', 'encryptedSecretsMetadata', 'encryptedSecretsKeyVersion']);
