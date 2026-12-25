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

const isSandbox = !isProd;

const polarClient = createPolarBillingClient({
  apiKey: isSandbox
    ? (process.env.POLAR_SANDBOX_API_KEY ?? process.env.POLAR_API_KEY)
    : process.env.POLAR_API_KEY,
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET,
  sandbox: isSandbox,
  payAsYouGoProductId: process.env.POLAR_PAY_AS_YOU_GO_PRODUCT_ID,
});

export const billingRegistry = makeAdapterRegistry<BillingClient>();
billingRegistry.register(BillingProvider.polar, polarClient);

export const defaultBillingClient = resolveAdapterForEnvironment<BillingClient>({
  prod: polarClient,
  staging: polarClient,
  pr: polarClient,
  default: polarClient,
});

export const billingClientForProvider = (provider: BillingProvider): BillingClient =>
  billingRegistry.get(provider);
