/**
 * @atlas
 * @kind utils
 * @partOf feature:segment
 * @uses infrastructure:prisma
 */
import { requiredPolymorphicKeyColumn, rowPolymorphicAxisPointsAt } from '@template/db';
import type { ProviderModel } from '@template/db/generated/client/enums';

type OwnerColumns = { ownerModel: ProviderModel } & Record<string, unknown>;

export const segmentOwnerFk = (ownerModel: ProviderModel): string =>
  requiredPolymorphicKeyColumn('Segment', 'ownerModel', ownerModel);

export const segmentOwnerId = (segment: OwnerColumns): string =>
  rowPolymorphicAxisPointsAt(segment, 'Segment', 'ownerModel')!.id;

export const customerRelationshipProviderFk = (ownerModel: ProviderModel): string =>
  requiredPolymorphicKeyColumn('CustomerRelationship', 'providerModel', ownerModel);
