/**
 * @atlas
 * @kind utils
 * @partOf primitive:flows
 * @uses none
 */
import type { Flow } from '@template/sdk';
import { AUTH_PATHS } from '@template/shared/auth/authPaths';
import { pathnameOf } from '@template/ui/lib/flows/pathnameOf';

const ALWAYS_ON_PATH = [
  AUTH_PATHS.login,
  AUTH_PATHS.authCallback,
  AUTH_PATHS.twoFactor,
  AUTH_PATHS.forgotPassword,
  AUTH_PATHS.resetPassword,
  '/dashboard',
];

export const isOnFlowPath = (pathname: string, flow: Flow): boolean =>
  [
    ...ALWAYS_ON_PATH,
    ...(flow.returnUrl ? [pathnameOf(flow.returnUrl)] : []),
    ...flow.steps.flatMap(({ to }) => (to ? [pathnameOf(to)] : [])),
  ].includes(pathname);
