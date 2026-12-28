/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma
 * @uses none
 */
import { faker } from '@faker-js/faker';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { nextFactorySequenceNumber, registerFactory } from '@template/db/test/factory';
import { fileStorageKey, fileStorageKeyNamespace } from '@template/shared/artifact';

const fileVersionFactory = registerFactory('FileVersion', {
  defaults: () => ({
    version: nextFactorySequenceNumber(),
    key: fileStorageKey(
      fileStorageKeyNamespace.object,
      `${nextFactorySequenceNumber()}-${faker.string.uuid()}`,
    ),
    contentType: 'image/png',
    size: faker.number.int({ min: 1_000, max: 5_000_000 }),
    sha256: faker.string.hexadecimal({ length: 64, casing: 'lower', prefix: '' }),
    status: FileVersionStatus.active,
    confirmedAt: new Date(),
  }),
  dependencies: {
    artifact: { modelName: 'Artifact', foreignKey: { id: 'artifactId' } },
  },
});

export const buildFileVersion = fileVersionFactory.build;
export const createFileVersion = fileVersionFactory.create;
