/**
 * @atlas
 * @kind factory
 * @partOf infrastructure:prisma, primitive:testFactories
 * @uses none
 */
import { registerFactory } from '@template/db/test/factory';

const billingResourceFactory = registerFactory('BillingResource', {
  defaults: () => ({}),
});

export const buildBillingResource = billingResourceFactory.build;
export const createBillingResource = billingResourceFactory.create;
