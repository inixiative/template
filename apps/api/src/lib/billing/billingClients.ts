/**
 * @atlas
 * @kind adapter
 * @partOf infrastructure:billing
 * @uses primitive:shared
 */
import { BillingProvider } from '@template/db/generated/client/enums';
import { makeAdapterRegistry, resolveAdapterForEnvironment } from '@template/shared/adapter';
import { isProd } from '@template/shared/utils';
import { createPolarBillingClient } from '#/lib/billing/client/polar';
import type { BillingClient } from '#/lib/billing/types';

const polarClient = createPolarBillingClient({
  apiKey: process.env.POLAR_API_KEY,
  sandbox: !isProd,
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET,
  payAsYouGoProductId: process.env.POLAR_PAY_AS_YOU_GO_PRODUCT_ID,
});

export const billingRegistry = makeAdapterRegistry<BillingClient>();
billingRegistry.register(BillingProvider.polar, polarClient);

export const defaultBillingClient = resolveAdapterForEnvironment<BillingClient>({
  default: polarClient,
});

export const billingClientForProvider = (provider: BillingProvider): BillingClient =>
  billingRegistry.get(provider);
