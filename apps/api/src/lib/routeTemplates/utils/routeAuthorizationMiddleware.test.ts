import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { routeAuthorizationMiddleware } from '#/lib/routeTemplates/utils/routeAuthorizationMiddleware';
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

  it('returns validateAuthenticatedMiddleware for deferred top-level permission: create', () => {
    expect(
      routeAuthorizationMiddlewareFor(
        { permission: 'create', bodySchema: z.object({ name: z.string() }) },
        'organizationCreate',
      ),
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

  it('refuses deferred create routes with non-model accessors, loaded :id resources, or optional JSON bodies', () => {
    expect(() =>
      routeAuthorizationMiddlewareFor(
        { model: Modules.me, permission: 'create', bodySchema: z.object({ name: z.string() }) },
        'meCreate',
      ),
    ).toThrow("permission 'create' requires a model accessor");

    expect(() =>
      routeAuthorizationMiddleware(
        {
          model: Modules.organization,
          permission: 'create',
          bodySchema: z.object({ name: z.string() }),
        },
        'organizationDuplicate',
        { hasLoadedResource: true },
      ),
    ).toThrow("top-level permission 'create' cannot be used on a route with a loaded :id resource");

    expect(() =>
      routeAuthorizationMiddlewareFor(
        {
          submodel: Modules.me,
          submodelPermission: 'create',
          bodySchema: z.object({ name: z.string() }),
        },
        'organizationCreateMe',
      ),
    ).toThrow("submodelPermission 'create' requires a model accessor");

    expect(() =>
      routeAuthorizationMiddlewareFor(
        {
          submodel: Modules.contact,
          submodelPermission: 'create',
          bodySchema: z.object({ type: z.string() }),
          bodyRequired: false,
        },
        'organizationCreateContact',
      ),
    ).toThrow('deferred create authorization requires a required JSON body');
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
        { selfAuthorized: 'projectCreateProjectIntegration' },
        'projectCreateProjectIntegration',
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
      'authenticated is declared as false',
    );
  });

  it('refuses public: false', () => {
    expect(() => routeAuthorizationMiddlewareFor({ public: false as never })).toThrow(
      'public is declared as false',
    );
  });

  it('refuses submodelPermission without a submodel', () => {
    expect(() => routeAuthorizationMiddlewareFor({ submodelPermission: 'read' })).toThrow(
      'submodelPermission requires submodel',
    );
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
        { permission: 'read', selfAuthorized: 'projectCreateProjectIntegration' },
        'projectCreateProjectIntegration',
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
      'is declared as undefined',
    );
    expect(() =>
      routeAuthorizationMiddlewareFor({ submodel: Modules.contact, submodelPermission: undefined }),
    ).toThrow('is declared as undefined');
    expect(() => routeAuthorizationMiddlewareFor({ selfAuthorized: undefined })).toThrow(
      'is declared as undefined',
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
      routeAuthorizationMiddlewareFor(
        { selfAuthorized: 'projectCreateProjectIntegration' },
        'organizationRead',
      ),
    ).toThrow("must match operationId 'organizationRead'");
  });
});
