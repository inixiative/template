/**
 * @atlas
 * @kind config
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';

export const DEGRADES_ON_SEGMENT_DEGRADATION: Record<RuleReferenceSourceModel, boolean> = {
  Segment: true,
  EmailComponent: true,
  EmailTemplate: true,
  Entitlement: false,
};
