/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Routes that only require an authenticated credential (no target record permission check);
 * sub-operations or actor identity enforce access downstream. Ordered by module.
 */
export const authenticatedOnlyRoutes = {
  // batch
  batchExecute:
    "Requires a credential (`validateAuthenticatedMiddleware`); each request in the batch runs its own route's check.",

  // identify
  identifyRead: "Answers with the caller's own actor; 401 without a credential.",
} as const satisfies Record<string, string>;
