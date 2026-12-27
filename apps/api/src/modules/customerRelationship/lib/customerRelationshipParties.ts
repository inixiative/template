/**
 * @atlas
 * @kind type
 * @partOf feature:customerRelationship
 * @uses infrastructure:prisma
 */
import { type ModelName, rowPolymorphicAxisPointsAt } from '@template/db';
import type { CustomerRelationship } from '@template/db/generated/client/client';
import type { CustomerModel, ProviderModel } from '@template/db/generated/client/enums';

export type CustomerParty = { customerModel: CustomerModel; customerId: string };

export type ProviderParty = { providerModel: ProviderModel; providerId: string };

export const customerPartyOfRow = (
  { model, axis }: { model: ModelName; axis: string },
  row: Record<string, unknown>,
): CustomerParty | null => {
  const target = rowPolymorphicAxisPointsAt(row, model, axis);
  return target ? { customerModel: target.model as CustomerModel, customerId: target.id } : null;
};

export const providerPartyOfCustomerRelationship = (
  customerRelationship: CustomerRelationship,
): ProviderParty | null => {
  const target = rowPolymorphicAxisPointsAt(
    customerRelationship,
    'CustomerRelationship',
    'providerModel',
  );
  return target ? { providerModel: target.model as ProviderModel, providerId: target.id } : null;
};
