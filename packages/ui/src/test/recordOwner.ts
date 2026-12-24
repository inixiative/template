/**
 * @atlas
 * @kind type, constant
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { IntegrationSummaryRecord } from '@template/ui/lib/projectContextQueries';

export type RecordOwner = Pick<IntegrationSummaryRecord, 'ownerModel'> &
  Partial<Pick<IntegrationSummaryRecord, 'organizationId' | 'spaceId' | 'userId'>>;

export const noOwnerIds = { userId: null, organizationId: null, spaceId: null };
