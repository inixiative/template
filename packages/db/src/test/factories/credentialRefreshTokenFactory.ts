/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma, primitive:testFactories
 * @uses none
 */
import { faker } from '@faker-js/faker';
import { nextFactorySequenceNumber, registerFactory } from '@template/db/test/factory';

const credentialRefreshTokenFactory = registerFactory('CredentialRefreshToken', {
  defaults: () => ({
    hash: `${nextFactorySequenceNumber()}-${faker.string.alphanumeric(64)}`,
  }),
});

export const buildCredentialRefreshToken = credentialRefreshTokenFactory.build;
export const createCredentialRefreshToken = credentialRefreshTokenFactory.create;
