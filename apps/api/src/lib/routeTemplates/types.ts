/**
 * @atlas
 * @kind type
 * @partOf primitive:routeTemplates
 * @uses none
 */
import type { RouteConfig, z } from '@hono/zod-openapi';
import type { LensNarrowing } from '@inixiative/json-rules';
import type { Action } from '@template/permissions/client';
import type { ActionRule } from '@template/permissions/rebac';
import type { MiddlewareHandler } from 'hono';
import type { Module } from '#/modules/modules';
import type { SelfAuthorizedRouteId } from '#/modules/selfAuthorizedRoutes';

export type ZodSchema = z.ZodObject<Record<string, z.ZodType>>;

export type ZodResponseSchema = z.ZodType;

export type RequestRefinement = {
  bivarianceHack(value: unknown, ctx: z.RefinementCtx): void | Promise<void>;
}['bivarianceHack'];

export type RouteForbid = {
  tokens?: boolean;
  jwt?: boolean;
  spoof?: boolean;
  batch?: boolean;
};

export type RouteArgs = Omit<RouteConfig, 'path' | 'method' | 'responses' | 'request'> & {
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
  filterLens?: LensNarrowing;
  includeDeleted?: boolean;
  forbid?: RouteForbid;
  rateLimits?: readonly MiddlewareHandler[];
  permission?: ActionRule;
  submodelPermission?: Action;
  public?: true;
  selfAuthorized?: SelfAuthorizedRouteId;
};

export type RouteAuthorization =
  | {
      permission: ActionRule;
      submodelPermission?: never;
      public?: never;
      selfAuthorized?: never;
      admin?: false;
      internal?: false;
    }
  | {
      submodel: Module;
      submodelPermission: Action;
      permission?: never;
      public?: never;
      selfAuthorized?: never;
      admin?: false;
      internal?: false;
    }
  | {
      public: true;
      permission?: never;
      submodelPermission?: never;
      selfAuthorized?: never;
      admin?: false;
      internal?: false;
    }
  | {
      selfAuthorized: SelfAuthorizedRouteId;
      permission?: never;
      submodelPermission?: never;
      public?: never;
      admin?: false;
      internal?: false;
    }
  | {
      admin: true;
      internal?: false;
      permission?: never;
      submodelPermission?: never;
      public?: never;
      selfAuthorized?: never;
    }
  | {
      internal: true;
      admin?: false;
      permission?: never;
      submodelPermission?: never;
      public?: never;
      selfAuthorized?: never;
    };
