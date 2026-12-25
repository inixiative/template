/**
 * @atlas
 * @kind constant
 * @partOf infrastructure:prisma
 * @uses primitive:shared
 */
import type { OwnerScopeBoundary } from '@template/shared/utils/ownerContainmentViolation';

export type OwnerBoundaryRow = OwnerScopeBoundary & { id: string };

export const OWNER_BOUNDARY_SELECT = {
  id: true,
  organizationId: true,
  spaceId: true,
  userId: true,
} as const;
