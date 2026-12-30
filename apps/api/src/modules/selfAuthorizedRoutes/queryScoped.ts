/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Reads whose authorization depends on a polymorphic owner perspective named in
 * query parameters (validated by query refinement and checked via ReBAC in the controller).
 * Ordered by module.
 */
export const queryScopedRoutes = {
  // communicationLog
  communicationLogReadLens:
    'Checks `db:CommunicationLog.read` on the owner perspective named in the query params, then intersects source values with admitted template/component reads.',
} as const satisfies Record<string, string>;
