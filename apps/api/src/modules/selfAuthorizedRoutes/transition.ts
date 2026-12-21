/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 *
 * Role-update routes whose permission check runs through `assertTransition` against
 * the target role requested in the validated body. Ordered by module.
 */
export const transitionRoutes = {
  // organizationUser
  organizationUserUpdate: '`assertTransition` checks the role change the body asks for.',

  // spaceUser
  spaceUserUpdate: '`assertTransition` checks the role change the body asks for.',
} as const satisfies Record<string, string>;
