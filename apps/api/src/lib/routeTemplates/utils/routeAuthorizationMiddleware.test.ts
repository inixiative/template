import { describe, expect, it } from 'bun:test';
import type { RouteConfig } from '@hono/zod-openapi';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { routeAuthorizationMiddleware } from '#/lib/routeTemplates/utils/routeAuthorizationMiddleware';
import { toOpenApi } from '#/lib/routeTemplates/utils/toOpenApi';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { Modules } from '#/modules/modules';

const routeAuthorizationMiddlewareFor = (
  args: Partial<RouteArgs>,
  operationId = 'organizationRead',
) => routeAuthorizationMiddleware({ model: Modules.organization, ...args }, operationId);

describe('routeAuthorizationMiddleware', () => {
  it('returns one validator middleware for permission', () => {
    expect(routeAuthorizationMiddlewareFor({ permission: 'read' })).toHaveLength(1);
  });

  it('returns one validator middleware for submodelPermission', () => {
    expect(
      routeAuthorizationMiddlewareFor({ submodel: Modules.contact, submodelPermission: 'create' }),
    ).toHaveLength(1);
    expect(
      routeAuthorizationMiddlewareFor({
        model: Modules.me,
        submodel: Modules.artifactPermission,
        submodelPermission: 'read',
      }),
    ).toHaveLength(1);
    expect(
      routeAuthorizationMiddlewareFor({
        model: Modules.spaceUser,
        submodel: Modules.artifactPermission,
        submodelPermission: 'read',
      }),
    ).toHaveLength(1);
  });

  it('returns validateAuthenticatedMiddleware for authenticated: true', () => {
    expect(routeAuthorizationMiddlewareFor({ authenticated: true }, 'identifyRead')).toEqual([
      validateAuthenticatedMiddleware,
    ]);
  });

  it('returns validateSuperadmin for admin routes', () => {
    expect(routeAuthorizationMiddlewareFor({ admin: true }, 'adminOrganizationReadMany')).toEqual([
      validateSuperadmin,
    ]);
  });

  it('returns no middleware for public: true', () => {
    expect(routeAuthorizationMiddlewareFor({ public: true })).toEqual([]);
  });

  it('returns no middleware for a matching registered selfAuthorized route', () => {
    expect(
      routeAuthorizationMiddlewareFor(
        { selfAuthorized: 'organizationCreate' },
        'organizationCreate',
      ),
    ).toEqual([]);
  });

  it('returns validateInternalSecret for internal routes', () => {
    expect(routeAuthorizationMiddlewareFor({ internal: true }, 'internalOrganizationRead')).toEqual(
      [validateInternalSecret],
    );
  });

  it('refuses a route with no authorization declaration', () => {
    expect(() => routeAuthorizationMiddlewareFor({})).toThrow('must declare one of');
  });

  it('refuses authenticated: false', () => {
    expect(() => routeAuthorizationMiddlewareFor({ authenticated: false as never })).toThrow(
      'authenticated must be true',
    );
  });

  it('refuses public: false', () => {
    expect(() => routeAuthorizationMiddlewareFor({ public: false as never })).toThrow(
      'public must be true',
    );
  });

  it('refuses submodelPermission without a submodel or on an ambiguous submodel relation', () => {
    expect(() => routeAuthorizationMiddlewareFor({ submodelPermission: 'read' })).toThrow(
      'submodelPermission requires submodel',
    );
    expect(() =>
      routeAuthorizationMiddlewareFor({ submodel: Modules.inquiry, submodelPermission: 'read' }),
    ).toThrow('canonical or unique relation');
    expect(() =>
      routeAuthorizationMiddlewareFor({
        model: Modules.organizationUser,
        submodel: Modules.entitlement,
        submodelPermission: 'read',
      }),
    ).toThrow('canonical or unique relation');
  });

  it('refuses two authorization declarations on one route', () => {
    expect(() => routeAuthorizationMiddlewareFor({ permission: 'read', public: true })).toThrow(
      'mutually exclusive',
    );
    expect(() => routeAuthorizationMiddlewareFor({ authenticated: true, public: true })).toThrow(
      'mutually exclusive',
    );
    expect(() =>
      routeAuthorizationMiddlewareFor({ permission: 'read', authenticated: true }),
    ).toThrow('mutually exclusive');
    expect(() =>
      routeAuthorizationMiddlewareFor({
        submodel: Modules.contact,
        permission: 'read',
        submodelPermission: 'read',
      }),
    ).toThrow('mutually exclusive');
    expect(() =>
      routeAuthorizationMiddlewareFor(
        { permission: 'read', selfAuthorized: 'organizationCreate' },
        'organizationCreate',
      ),
    ).toThrow('mutually exclusive');
  });

  it('refuses admin or internal combined with another declaration or each other', () => {
    expect(() => routeAuthorizationMiddlewareFor({ admin: true, internal: true })).toThrow(
      'mutually exclusive',
    );
    expect(() => routeAuthorizationMiddlewareFor({ admin: true, permission: 'read' })).toThrow(
      'mutually exclusive',
    );
    expect(() => routeAuthorizationMiddlewareFor({ internal: true, public: true })).toThrow(
      'mutually exclusive',
    );
  });

  it('refuses a declaration passed as undefined', () => {
    expect(() => routeAuthorizationMiddlewareFor({ permission: undefined })).toThrow(
      'declared with no value',
    );
    expect(() =>
      routeAuthorizationMiddlewareFor({ submodel: Modules.contact, submodelPermission: undefined }),
    ).toThrow('declared with no value');
    expect(() => routeAuthorizationMiddlewareFor({ selfAuthorized: undefined })).toThrow(
      'declared with no value',
    );
  });

  it('refuses a selfAuthorized value that is not registered or is a prototype key', () => {
    expect(() =>
      routeAuthorizationMiddlewareFor(
        { selfAuthorized: 'notARealRoute' as never },
        'notARealRoute',
      ),
    ).toThrow('not registered in selfAuthorizedRoutes');
    expect(() =>
      routeAuthorizationMiddlewareFor({ selfAuthorized: 'toString' as never }, 'toString'),
    ).toThrow('not registered in selfAuthorizedRoutes');
  });

  it('refuses a selfAuthorized value that does not match the route operationId', () => {
    expect(() =>
      routeAuthorizationMiddlewareFor({ selfAuthorized: 'organizationCreate' }, 'organizationRead'),
    ).toThrow("must match operationId 'organizationRead'");
  });

  it('toOpenApi fails closed on public: false, authenticated: false, or unregistered selfAuthorized keys', () => {
    const baseRoute = {
      method: 'get',
      path: '/probe',
      operationId: 'probeRoute',
      responses: { 200: { description: 'ok' } },
    } as RouteConfig;
    expect(() => toOpenApi({ ...baseRoute, authenticated: false as never })).toThrow(
      'authenticated must be true',
    );
    expect(() => toOpenApi({ ...baseRoute, public: false as never })).toThrow(
      'public must be true',
    );
    expect(() => toOpenApi({ ...baseRoute, selfAuthorized: 'notARealRoute' as never })).toThrow(
      'not registered in selfAuthorizedRoutes',
    );
    expect(() => toOpenApi({ ...baseRoute, selfAuthorized: 'toString' as never })).toThrow(
      'not registered in selfAuthorizedRoutes',
    );
  });
});
