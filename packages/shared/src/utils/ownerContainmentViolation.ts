/**
 * @atlas
 * @kind validator
 * @partOf primitive:shared
 * @uses none
 */
export type OwnerScopeBoundary = {
  organizationId: string | null;
  spaceId: string | null;
  userId: string | null;
};

type LabelledBoundary = { label: string; boundary: OwnerScopeBoundary };

/**
 * Why `container`, a row its owner lends out, cannot attach to `contained`: a container reaches only
 * what sits inside its own owner. Returns a 422-safe message, or `null` when it may attach.
 */
export const ownerContainmentViolation = (
  { label: contained, boundary: inner }: LabelledBoundary,
  { label: container, boundary: outer }: LabelledBoundary,
): string | null => {
  if (inner.organizationId !== outer.organizationId)
    return `${contained} and ${container} must belong to the same organization`;
  if (outer.spaceId !== null && inner.spaceId !== outer.spaceId)
    return `Space-scoped ${container} can only attach to a ${contained} in the same space`;
  if (outer.userId !== null && inner.userId !== outer.userId)
    return `User-scoped ${container} can only attach to a ${contained} owned by the same user`;
  if (inner.organizationId === null && inner.userId !== outer.userId)
    return `Personal ${contained} and ${container} must belong to the same user`;
  return null;
};
