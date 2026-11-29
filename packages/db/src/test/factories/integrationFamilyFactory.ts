/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma, primitive:testFactories
 * @uses none
 */
import { registerFactory } from '@template/db/test/factory';

const integrationFamilyFactory = registerFactory('IntegrationFamily', {
  defaults: () => ({ integrationFamily: 'google' }),
});

export const buildIntegrationFamily = integrationFamilyFactory.build;
export const createIntegrationFamily = integrationFamilyFactory.create;
