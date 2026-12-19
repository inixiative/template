/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Entitlement mutations whose checks are owned per row by the entitlement writer
 * (`validateEntitlementWriter` + `changeEntitlements`, including the Inquiry approval path).
 * Ordered by module.
 */
export const entitlementWriterRoutes = {
  // organizationUser
  organizationUserCreateManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  organizationUserDeleteManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',

  // spaceUser
  spaceUserCreateManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
  spaceUserDeleteManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',

  // token
  tokenDeleteManyEntitlements:
    'The entitlement writer owns the check for every holder kind and for the approval path (`validateEntitlementWriter`, then `changeEntitlements` on each row in the body).',
} as const satisfies Record<string, string>;
