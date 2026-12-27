/**
 * @atlas
 * @kind config
 * @partOf feature:auth
 * @uses none
 */
export const AUTH_PATHS = {
  login: '/login',
  signUp: '/signup',
  forgotPassword: '/forgotPassword',
  resetPassword: '/resetPassword',
  authCallback: '/auth/callback',
  twoFactor: '/twoFactor',
} as const;
