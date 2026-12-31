/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma, primitive:testFactories
 * @uses none
 */
import { faker } from '@faker-js/faker';
import { CredentialMethod } from '@template/db/generated/client/enums';
import { registerFactory } from '@template/db/test/factory';

const credentialFactory = registerFactory('Credential', {
  defaults: () => ({
    name: faker.company.name(),
    method: CredentialMethod.bearer,
    encryptedSecrets: 'test-encrypted-secrets',
    encryptedSecretsMetadata: { iv: 'test-iv', authTag: 'test-auth-tag' },
    encryptedSecretsKeyVersion: 1,
  }),
  dependencies: {
    resourceIntegration: {
      modelName: 'Integration',
      foreignKey: { id: 'resourceIntegrationId' },
      required: true,
    },
  },
});

export const buildCredential = credentialFactory.build;
export const createCredential = credentialFactory.create;
