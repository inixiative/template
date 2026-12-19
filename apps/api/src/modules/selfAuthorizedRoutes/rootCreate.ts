/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Top-level create routes with no loaded parent record or owner; the controller constructs
 * a pseudo-record and runs the model's `create` check directly. Ordered by module.
 */
export const rootCreateRoutes = {
  // organization
  organizationCreate:
    "A top-level create has no loaded record or owner to declare on; the controller checks `create` on a pseudo organization (the rule admits a user or a user's delegate).",
} as const satisfies Record<string, string>;
