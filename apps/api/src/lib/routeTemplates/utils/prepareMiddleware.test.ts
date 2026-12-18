import { describe, expect, it } from 'bun:test';
import type { RouteConfig } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { prepareMiddleware } from '#/lib/routeTemplates/utils/prepareMiddleware';
import { Modules } from '#/modules/modules';

const routeOwnMiddleware: MiddlewareHandler = async (_c, next) => next();

const prepared = (args: Partial<RouteArgs>) =>
  prepareMiddleware(
    { model: Modules.organization, middleware: [routeOwnMiddleware], ...args },
    { skipId: false, route: () => ({}) as RouteConfig },
  );

describe('a route declares its permission; the route template runs the check', () => {
  it('adds one check for a declared permission, after the route own middleware', () => {
    const undeclared = prepared({});
    const declared = prepared({ permission: 'read' });

    expect(undeclared.at(-1)).toBe(routeOwnMiddleware);
    expect(declared).toHaveLength(undeclared.length + 1);
    expect(declared.at(-2)).toBe(routeOwnMiddleware);
  });

  it('adds one check for a declared submodel permission', () => {
    const declared = prepared({ submodel: Modules.contact, submodelPermission: 'create' });

    expect(declared).toHaveLength(prepared({ submodel: Modules.contact }).length + 1);
    expect(declared.at(-2)).toBe(routeOwnMiddleware);
  });

  it('adds no check to a public route', () => {
    expect(prepared({ public: true }).at(-1)).toBe(routeOwnMiddleware);
  });

  it('refuses a route that declares two', () => {
    expect(() => prepared({ permission: 'read', public: true })).toThrow('mutually exclusive');
    expect(() =>
      prepared({ submodel: Modules.contact, permission: 'read', submodelPermission: 'read' }),
    ).toThrow('mutually exclusive');
  });

  it('refuses a declaration with no value, which would add no check', () => {
    expect(() => prepared({ permission: undefined })).toThrow('declared with no value');
    expect(() => prepared({ submodel: Modules.contact, submodelPermission: undefined })).toThrow(
      'declared with no value',
    );
  });
});
