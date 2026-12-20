/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
import { selfAuthorizedRoutes } from '#/modules/selfAuthorizedRoutes';

export const AUTHORIZATION_OPENAPI_EXTENSIONS = {
  permission: 'x-permission',
  submodelPermission: 'x-submodel-permission',
  authenticated: 'x-authenticated',
  public: 'x-public',
  selfAuthorized: 'x-self-authorized',
} as const;

export type AuthorizationKey = keyof typeof AUTHORIZATION_OPENAPI_EXTENSIONS;

export const AUTHORIZATION_KEYS = Object.keys(
  AUTHORIZATION_OPENAPI_EXTENSIONS,
) as readonly AuthorizationKey[];

export const resolveAuthorizationExtensionValueOrThrow = (
  key: AuthorizationKey,
  value: unknown,
  routeLabel: string,
): unknown => {
  if (key === 'authenticated' || key === 'public') {
    if (value !== true) {
      throw new Error(`${routeLabel}: ${key} must be true`);
    }
    return true;
  }
  if (key === 'selfAuthorized') {
    if (typeof value !== 'string' || !Object.hasOwn(selfAuthorizedRoutes, value)) {
      throw new Error(
        `${routeLabel}: selfAuthorized '${String(value)}' is not registered in selfAuthorizedRoutes`,
      );
    }
    return selfAuthorizedRoutes[value as keyof typeof selfAuthorizedRoutes].category;
  }
  return value;
};
