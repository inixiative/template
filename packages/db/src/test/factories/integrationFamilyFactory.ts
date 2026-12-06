/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma, primitive:testFactories
 * @uses none
 */
import { nextFactorySequenceNumber, registerFactory } from '@template/db/test/factory';

const integrationFamilyFactory = registerFactory('IntegrationFamily', {
  defaults: () => ({ key: 'google' as const, name: `Family ${nextFactorySequenceNumber()}` }),
});

export const buildIntegrationFamily = integrationFamilyFactory.build;
export const createIntegrationFamily = integrationFamilyFactory.create;
