import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import type { RouteArgs, RouteOperation } from '#/lib/routeTemplates/types';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { routeAuthorizationMiddleware } from '#/lib/routeTemplates/utils/routeAuthorizationMiddleware';
import { validateRoute } from '#/lib/routeTemplates/utils/validateRoute';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { validateInternalSecret } from '#/middleware/validations/validateInternalSecret';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { Modules } from '#/modules/modules';

const routeAuthorizationMiddlewareFor = (args: Partial<RouteArgs>) =>
  routeAuthorizationMiddleware(resolveRouteArgs('read', { model: Modules.organization, ...args }));

const validateRouteFor = (
  args: Partial<RouteArgs>,
  operation: RouteOperation = 'read',
  operationIdOverride?: string,
) => {
  const routeArgs = resolveRouteArgs(operation, {
    model: Modules.organization,
    skipId: true,
    ...args,
  });
  return validateRoute(
    operationIdOverride ? { ...routeArgs, operationId: operationIdOverride } : routeArgs,
  );
};

describe('routeAuthorizationMiddleware', () => {
  it('returns one validator middleware for permission', () => {
    expect(routeAuthorizationMiddlewareFor({ permission: 'read' })).toHaveLength(1);
  });

  it('returns validateAuthenticatedMiddleware for deferred top-level permission: create', () => {
    expect(
      routeAuthorizationMiddlewareFor({
        permission: 'create',
        bodySchema: z.object({ name: z.string() }),
      }),
    ).toEqual([validateAuthenticatedMiddleware]);
  });

  it('returns validateAuthenticatedMiddleware for deferred submodelPermission: create', () => {
    expect(
      routeAuthorizationMiddlewareFor({
        submodel: Modules.contact,
        submodelPermission: 'create',
        bodySchema: z.object({ type: z.string() }),
      }),
    ).toEqual([validateAuthenticatedMiddleware]);

    expect(
      routeAuthorizationMiddlewareFor({
        submodel: Modules.emailTemplate,
        submodelPermission: 'create',
        query: z.object({ slug: z.string() }),
      }),
    ).toEqual([validateAuthenticatedMiddleware]);

    expect(
      routeAuthorizationMiddlewareFor({
        submodel: Modules.contact,
        submodelPermission: 'create',
      }),
    ).toEqual([validateAuthenticatedMiddleware]);
  });

  it('returns one validator middleware for non-create submodelPermission', () => {
    const middleware = routeAuthorizationMiddlewareFor({
      submodel: Modules.contact,
      submodelPermission: 'read',
    });
    expect(middleware).toHaveLength(1);
    expect(middleware[0]).not.toBe(validateAuthenticatedMiddleware);
  });

  it('returns validateAuthenticatedMiddleware for authenticated: true', () => {
    expect(routeAuthorizationMiddlewareFor({ authenticated: true })).toEqual([
      validateAuthenticatedMiddleware,
    ]);
  });

  it('returns validateSuperadmin for admin routes', () => {
    expect(routeAuthorizationMiddlewareFor({ admin: true })).toEqual([validateSuperadmin]);
  });

  it('returns no middleware for public: true', () => {
    expect(routeAuthorizationMiddlewareFor({ public: true })).toEqual([]);
  });

  it('returns no middleware for filteredList selfAuthorized routes and validateAuthenticatedMiddleware for authenticated selfAuthorized categories', () => {
    expect(
      routeAuthorizationMiddlewareFor({ selfAuthorized: 'organizationReadManyProjects' }),
    ).toEqual([]);
    expect(
      routeAuthorizationMiddlewareFor({ selfAuthorized: 'projectCreateProjectIntegration' }),
    ).toEqual([validateAuthenticatedMiddleware]);
    expect(routeAuthorizationMiddlewareFor({ selfAuthorized: 'communicationLogReadLens' })).toEqual(
      [validateAuthenticatedMiddleware],
    );
    expect(routeAuthorizationMiddlewareFor({ selfAuthorized: 'organizationUserUpdate' })).toEqual([
      validateAuthenticatedMiddleware,
    ]);
  });

  it('returns validateInternalSecret for internal routes', () => {
    expect(routeAuthorizationMiddlewareFor({ internal: true })).toEqual([validateInternalSecret]);
  });
});

describe('validateRoute', () => {
  it('refuses deferred create routes with non-model accessors or permission: create on a loaded record', () => {
    expect(() =>
      validateRouteFor(
        { model: Modules.me, permission: 'create', bodySchema: z.object({ name: z.string() }) },
        'create',
      ),
    ).toThrow("meCreate: permission 'create' requires a model accessor");

    expect(() =>
      validateRouteFor(
        {
          submodel: Modules.me,
          submodelPermission: 'create',
          bodySchema: z.object({ name: z.string() }),
        },
        'create',
      ),
    ).toThrow("organizationCreateMe: submodelPermission 'create' requires a model accessor");

    expect(() =>
      validateRouteFor(
        {
          submodel: Modules.contact,
          permission: 'create',
          bodySchema: z.object({ label: z.string() }),
        },
        'create',
      ),
    ).toThrow(
      "organizationCreateContact: permission 'create' cannot be checked on a loaded record; use submodelPermission",
    );
  });

  it('refuses a route with no authorization declaration', () => {
    expect(() => validateRouteFor({})).toThrow('must declare one of');
  });

  it('refuses authenticated: false', () => {
    expect(() => validateRouteFor({ authenticated: false as never })).toThrow(
      'authenticated is declared as false',
    );
  });

  it('refuses public: false', () => {
    expect(() => validateRouteFor({ public: false as never })).toThrow(
      'public is declared as false',
    );
  });

  it('refuses submodelPermission without a submodel', () => {
    expect(() => validateRouteFor({ submodelPermission: 'read' })).toThrow(
      'submodelPermission requires submodel',
    );
  });

  it('refuses two authorization declarations on one route', () => {
    expect(() => validateRouteFor({ permission: 'read', public: true })).toThrow(
      'mutually exclusive',
    );
    expect(() => validateRouteFor({ authenticated: true, public: true })).toThrow(
      'mutually exclusive',
    );
    expect(() => validateRouteFor({ permission: 'read', authenticated: true })).toThrow(
      'mutually exclusive',
    );
    expect(() =>
      validateRouteFor({
        submodel: Modules.contact,
        permission: 'read',
        submodelPermission: 'read',
      }),
    ).toThrow('mutually exclusive');
    expect(() =>
      validateRouteFor(
        {
          model: Modules.project,
          submodel: Modules.projectIntegration,
          permission: 'read',
          selfAuthorized: 'projectCreateProjectIntegration',
        },
        'create',
      ),
    ).toThrow('mutually exclusive');
  });

  it('refuses admin or internal combined with another declaration or each other', () => {
    expect(() => validateRouteFor({ admin: true, internal: true })).toThrow('mutually exclusive');
    expect(() => validateRouteFor({ admin: true, permission: 'read' })).toThrow(
      'mutually exclusive',
    );
    expect(() => validateRouteFor({ internal: true, public: true })).toThrow('mutually exclusive');
  });

  it('refuses a declaration passed as undefined', () => {
    expect(() => validateRouteFor({ permission: undefined })).toThrow('is declared as undefined');
    expect(() =>
      validateRouteFor({ submodel: Modules.contact, submodelPermission: undefined }),
    ).toThrow('is declared as undefined');
    expect(() => validateRouteFor({ selfAuthorized: undefined })).toThrow(
      'is declared as undefined',
    );
  });

  it('refuses a selfAuthorized value that is not registered or is a prototype key', () => {
    expect(() =>
      validateRouteFor({ selfAuthorized: 'notARealRoute' as never }, 'read', 'notARealRoute'),
    ).toThrow('not registered in selfAuthorizedRoutes');
    expect(() =>
      validateRouteFor({ selfAuthorized: 'toString' as never }, 'read', 'toString'),
    ).toThrow('not registered in selfAuthorizedRoutes');
  });

  it('refuses a selfAuthorized value that does not match the route operationId', () => {
    expect(() =>
      validateRouteFor({ selfAuthorized: 'projectCreateProjectIntegration' }, 'read'),
    ).toThrow("must match operationId 'organizationRead'");
  });

  it('allows static: true only on public read routes', () => {
    expect(() => validateRouteFor({ public: true, static: true }, 'read')).not.toThrow();
    expect(() => validateRouteFor({ permission: 'read', static: true }, 'read')).toThrow(
      'static requires public: true',
    );
    expect(() => validateRouteFor({ public: true, static: true }, 'create')).toThrow(
      'static is only allowed on read routes',
    );
  });
});
