/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses none
 */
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
