/**
 * @atlas
 * @kind type
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { RouteConfig, z } from '@hono/zod-openapi';
import type { LensNarrowing } from '@inixiative/json-rules';
import type { Action } from '@template/permissions/client';
import type { MiddlewareHandler } from 'hono';
import type { Module } from '#/modules/modules';
import type { SelfAuthorizedRouteId } from '#/modules/selfAuthorizedRoutes';

export type ZodSchema = z.ZodObject<Record<string, z.ZodType>>;

export type ZodResponseSchema = z.ZodType;

export type RequestRefinement = {
  bivarianceHack(value: unknown, ctx: z.RefinementCtx): void | Promise<void>;
}['bivarianceHack'];

export type RouteOperation = 'create' | 'read' | 'update' | 'delete' | 'action';

export type HasId<T extends RouteArgs, O extends RouteOperation> = T['skipId'] extends true
  ? false
  : T['submodel'] extends string
    ? true
    : T['many'] extends true
      ? false
      : O extends 'create'
        ? false
        : true;

export type ResolvedRouteArgs<
  T extends RouteArgs = RouteArgs,
  O extends RouteOperation = RouteOperation,
> = Omit<T, 'skipId'> & {
  operation: O;
  operationId: string;
  hasId: HasId<T, O>;
};

export type RouteForbid = {
  tokens?: boolean;
  jwt?: boolean;
  spoof?: boolean;
  batch?: boolean;
};

export type RouteArgs = Omit<
  RouteConfig,
  'path' | 'method' | 'responses' | 'request' | 'operationId'
> & {
  model: Module;
  submodel?: Module;
  action?: string;
  params?: ZodSchema;
  query?: ZodSchema;
  responseSchema?: ZodResponseSchema;
  bodySchema?: ZodSchema;
  bodyRequired?: boolean;
  bodyRefinement?: RequestRefinement;
  queryRefinement?: RequestRefinement;
  paramsRefinement?: RequestRefinement;
  sanitizeKeys?: readonly string[];
  skipId?: boolean;
  many?: boolean;
  paginate?: boolean | 'cursor';
  admin?: boolean;
  internal?: boolean;
  version?: `v${number}`;
  filterLens?: LensNarrowing;
  sourcesLens?: LensNarrowing;
  includeDeleted?: boolean;
  forbid?: RouteForbid;
  rateLimits?: readonly MiddlewareHandler[];
  requireRecentTwoFactor?: true;
  permission?: Action;
  submodelPermission?: Action;
  authenticated?: true;
  public?: true;
  static?: true;
  selfAuthorized?: SelfAuthorizedRouteId;
};

/** Checks a ReBAC action on the route's loaded record (`validatePermission`), or on the pseudo record built from the validated input in `makeController` for top-level `permission: 'create'`. */
export type RecordPermissionAuthorization = {
  permission: Action;
  submodelPermission?: never;
  authenticated?: never;
  public?: never;
  static?: never;
  selfAuthorized?: never;
  admin?: false;
  internal?: false;
};

/** Checks a ReBAC action on a pseudo submodel record under the loaded owner (`validateSubmodelPermission`, or `makeController` post-validation for `submodelPermission: 'create'`). */
export type SubmodelPermissionAuthorization = {
  submodel: Module;
  submodelPermission: Action;
  permission?: never;
  authenticated?: never;
  public?: never;
  static?: never;
  selfAuthorized?: never;
  admin?: false;
  internal?: false;
};

/** Requires an authenticated user JWT or API token (`validateAuthenticatedMiddleware`, emits `x-authenticated: true`). */
export type AuthenticatedRouteAuthorization = {
  authenticated: true;
  permission?: never;
  submodelPermission?: never;
  public?: never;
  static?: never;
  selfAuthorized?: never;
  admin?: false;
  internal?: false;
};

/** Intentionally answers without authentication or permission checks (emits `x-public: true`). Set `static: true` when the response is identical for every caller and fixed per deploy (emits `x-static: true`). */
export type PublicRouteAuthorization = {
  public: true;
  static?: true;
  requireRecentTwoFactor?: never;
  permission?: never;
  submodelPermission?: never;
  authenticated?: never;
  selfAuthorized?: never;
  admin?: false;
  internal?: false;
};

/** Authorized in the controller or service; must match an entry in `modules/selfAuthorizedRoutes` (`x-self-authorized: <category>`). */
export type SelfAuthorizedRouteAuthorization = {
  selfAuthorized: SelfAuthorizedRouteId;
  permission?: never;
  submodelPermission?: never;
  authenticated?: never;
  public?: never;
  static?: never;
  admin?: false;
  internal?: false;
};

/** Platform superadmin-only route (`validateSuperadmin`, mounted under `/api/admin`). */
export type AdminRouteAuthorization = {
  admin: true;
  internal?: false;
  permission?: never;
  submodelPermission?: never;
  authenticated?: never;
  public?: never;
  static?: never;
  selfAuthorized?: never;
};

/** Internal service-to-service route authenticated by `x-internal-secret` (`validateInternalSecret`, mounted under `/api/internal`). */
export type InternalRouteAuthorization = {
  internal: true;
  requireRecentTwoFactor?: never;
  admin?: false;
  permission?: never;
  submodelPermission?: never;
  authenticated?: never;
  public?: never;
  static?: never;
  selfAuthorized?: never;
};

export type RouteTwoFactorRequirement =
  | { requireRecentTwoFactor?: never }
  | { requireRecentTwoFactor: true; forbid: RouteForbid & { tokens: true; jwt?: false } };

export type RouteAuthorization = (
  | RecordPermissionAuthorization
  | SubmodelPermissionAuthorization
  | AuthenticatedRouteAuthorization
  | PublicRouteAuthorization
  | SelfAuthorizedRouteAuthorization
  | AdminRouteAuthorization
  | InternalRouteAuthorization
) &
  RouteTwoFactorRequirement;
