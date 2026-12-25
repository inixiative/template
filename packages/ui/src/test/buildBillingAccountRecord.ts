/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories, primitive:sdk
 */
import { buildBillingAccount } from '@template/db/test';
import type { OwnerBillingAccount } from '@template/ui/hooks/useOwnerBillingAccounts';
import { noOwnerIds, type RecordOwner } from '@template/ui/test/recordOwner';
import { omit } from 'es-toolkit';

export const buildBillingAccountRecord = async (
  input: RecordOwner & Partial<Omit<OwnerBillingAccount, keyof RecordOwner>>,
): Promise<OwnerBillingAccount> => {
  const { entity } = await buildBillingAccount({
    status: 'incomplete',
    isDefault: false,
    sharing: 'inherit',
    isShared: false,
    paymentMethodBrand: null,
    paymentMethodLast4: null,
    ...noOwnerIds,
    ...input,
  });
  return omit(entity.__serialize(), ['externalCustomerId', 'externalSubscriptionId']);
};
