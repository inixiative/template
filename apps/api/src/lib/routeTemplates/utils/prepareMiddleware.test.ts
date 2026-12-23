import { describe, expect, it } from 'bun:test';
import { PlatformRole } from '@template/db/generated/client/enums';
import { TWO_FACTOR_REVERIFY_REQUIRED_CODE } from '@template/shared/auth/twoFactor';
import type { MiddlewareHandler } from 'hono';
import type { RouteArgs, RouteOperation } from '#/lib/routeTemplates/types';
import { prepareMiddleware } from '#/lib/routeTemplates/utils/prepareMiddleware';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { meResourceMiddleware } from '#/middleware/resources/meResourceMiddleware';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { Modules } from '#/modules/modules';
import { createTestApp } from '#tests/createTestApp';
import { get, parseErrorBody } from '#tests/utils/request';

const firstRateLimit: MiddlewareHandler = async (_c, next) => next();
const secondRateLimit: MiddlewareHandler = async (_c, next) => next();
const routeOwnMiddleware: MiddlewareHandler = async (_c, next) => next();

const prepareMiddlewareFor = (
  args: Partial<RouteArgs>,
  operation: RouteOperation = 'read',
  operationId?: string,
) => {
  const resolved = resolveRouteArgs(operation, {
    model: Modules.organization,
    middleware: [routeOwnMiddleware],
    ...args,
  });
  return prepareMiddleware(operationId ? { ...resolved, operationId } : resolved);
};

describe('prepareMiddleware', () => {
  it('runs declared permission check before the route own middleware', () => {
    const publicChain = prepareMiddlewareFor({ public: true });
    const permissionChain = prepareMiddlewareFor({ permission: 'read' });

    expect(publicChain.at(-1)).toBe(routeOwnMiddleware);
    expect(permissionChain).toHaveLength(publicChain.length + 1);
    expect(permissionChain.at(-1)).toBe(routeOwnMiddleware);
    expect(permissionChain.at(-2)).not.toBe(routeOwnMiddleware);
  });

  it('runs declared submodelPermission check before the route own middleware', () => {
    const publicChain = prepareMiddlewareFor({ submodel: Modules.contact, public: true });
    const submodelChain = prepareMiddlewareFor({
      submodel: Modules.contact,
      submodelPermission: 'read',
    });

    expect(submodelChain).toHaveLength(publicChain.length + 1);
    expect(submodelChain.at(-1)).toBe(routeOwnMiddleware);
  });

  it('refuses route middleware on a deferred create route', () => {
    expect(() =>
      prepareMiddlewareFor(
        { submodel: Modules.contact, submodelPermission: 'create' },
        'create',
        'organizationCreateContact',
      ),
    ).toThrow('deferred create routes cannot declare route middleware');
  });

  it('refuses top-level permission: create when the route loads an :id resource', () => {
    expect(() =>
      prepareMiddlewareFor(
        { permission: 'create', middleware: undefined },
        'action',
        'organizationDuplicate',
      ),
    ).toThrow("permission 'create' cannot be checked on a loaded record; use submodelPermission");
  });

  it('orders meResource -> routeArgs -> forbid -> rateLimits -> authorization -> requireRecentTwoFactor -> middleware', () => {
    const meChain = prepareMiddleware(
      resolveRouteArgs('read', {
        model: Modules.me,
        skipId: true,
        forbid: { tokens: true },
        rateLimits: [firstRateLimit, secondRateLimit],
        permission: 'read',
        requireRecentTwoFactor: true,
        middleware: [routeOwnMiddleware],
      }),
    );

    // meResource (0) -> routeArgsSetter (1) -> forbid (2) -> firstRateLimit (3) -> secondRateLimit (4) -> permission (5) -> recentTwoFactor (6) -> routeOwnMiddleware (7)
    expect(meChain.indexOf(meResourceMiddleware)).toBe(0);
    expect(meChain.indexOf(firstRateLimit)).toBe(3);
    expect(meChain.indexOf(secondRateLimit)).toBe(4);
    expect(meChain.indexOf(routeOwnMiddleware)).toBe(7);
    expect(meChain).toHaveLength(8);

    const adminChain = prepareMiddleware(
      resolveRouteArgs('action', {
        model: Modules.user,
        action: 'resetTwoFactor',
        skipId: true,
        forbid: { tokens: true },
        rateLimits: [firstRateLimit],
        admin: true,
        requireRecentTwoFactor: true,
        middleware: [routeOwnMiddleware],
      }),
    );

    // routeArgsSetter (0) -> forbid (1) -> firstRateLimit (2) -> validateSuperadmin (3) -> recentTwoFactor (4) -> routeOwnMiddleware (5)
    expect(adminChain.indexOf(firstRateLimit)).toBe(2);
    expect(adminChain.indexOf(validateSuperadmin)).toBe(3);
    expect(adminChain.indexOf(routeOwnMiddleware)).toBe(5);
    expect(adminChain).toHaveLength(6);
  });

  it('short-circuits authorization before requireRecentTwoFactor and requireRecentTwoFactor before route middleware at runtime', async () => {
    const calls: string[] = [];
    const trackedOwn: MiddlewareHandler = async (_c, next) => {
      calls.push('ownMiddleware');
      await next();
    };

    const chain = prepareMiddleware(
      resolveRouteArgs('action', {
        model: Modules.user,
        action: 'resetTwoFactor',
        skipId: true,
        forbid: { tokens: true },
        admin: true,
        requireRecentTwoFactor: true,
        middleware: [trackedOwn],
      }),
    );

    const mountAdminChain = ({
      platformRole,
      twoFactorEnabled,
      jwtTwoFactorVerifiedAt,
    }: {
      platformRole: PlatformRole;
      twoFactorEnabled: boolean;
      jwtTwoFactorVerifiedAt?: number;
    }) =>
      createTestApp({
        mockUser: {
          id: Bun.randomUUIDv7(),
          platformRole,
          twoFactorEnabled,
        } as never,
        mount: [
          (app) => {
            app.use('/test', async (c, next) => {
              c.set('authCredentialKind', 'jwt');
              if (jwtTwoFactorVerifiedAt !== undefined) {
                c.set('jwtTwoFactorVerifiedAt', jwtTwoFactorVerifiedAt);
              }
              await next();
            });
            for (const mw of chain) app.use('/test', mw);
            app.get('/test', (c) => {
              calls.push('handler');
              return c.json({ ok: true });
            });
          },
        ],
      }).fetch;

    const unauthorizedRes = await mountAdminChain({
      platformRole: PlatformRole.user,
      twoFactorEnabled: true,
    })(get('/test'));
    expect(unauthorizedRes.status).toBe(403);
    const unauthorizedBody = await parseErrorBody(unauthorizedRes);
    expect(unauthorizedBody.message).toBe('Superadmin access required');
    expect(calls).toEqual([]);

    const staleRes = await mountAdminChain({
      platformRole: PlatformRole.superadmin,
      twoFactorEnabled: true,
      jwtTwoFactorVerifiedAt: 0,
    })(get('/test'));
    expect(staleRes.status).toBe(403);
    const staleBody = await parseErrorBody(staleRes);
    expect(staleBody.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: TWO_FACTOR_REVERIFY_REQUIRED_CODE }),
      ]),
    );
    expect(calls).toEqual([]);

    const freshRes = await mountAdminChain({
      platformRole: PlatformRole.superadmin,
      twoFactorEnabled: true,
      jwtTwoFactorVerifiedAt: Math.floor(Date.now() / 1000),
    })(get('/test'));
    expect(freshRes.status).toBe(200);
    expect(calls).toEqual(['ownMiddleware', 'handler']);
  });

  it('short-circuits forbid before rateLimits and executes rateLimits before route middleware at runtime', async () => {
    const calls: string[] = [];
    const trackedFirstLimit: MiddlewareHandler = async (_c, next) => {
      calls.push('firstRateLimit');
      await next();
    };
    const trackedSecondLimit: MiddlewareHandler = async (_c, next) => {
      calls.push('secondRateLimit');
      await next();
    };
    const trackedOwn: MiddlewareHandler = async (_c, next) => {
      calls.push('ownMiddleware');
      await next();
    };

    const chain = prepareMiddleware(
      resolveRouteArgs('read', {
        model: Modules.organization,
        skipId: true,
        forbid: { tokens: true },
        rateLimits: [trackedFirstLimit, trackedSecondLimit],
        public: true,
        middleware: [trackedOwn],
      }),
    );

    const mountChain = (authCredentialKind: 'token' | 'jwt') =>
      createTestApp({
        mount: [
          (app) => {
            app.use('/test', async (c, next) => {
              c.set('authCredentialKind', authCredentialKind);
              await next();
            });
            for (const mw of chain) app.use('/test', mw);
            app.get('/test', (c) => {
              calls.push('handler');
              return c.json({ ok: true });
            });
          },
        ],
      }).fetch;

    const forbiddenRes = await mountChain('token')(get('/test'));
    expect(forbiddenRes.status).toBe(403);
    expect(calls).toEqual([]);

    const allowedRes = await mountChain('jwt')(get('/test'));
    expect(allowedRes.status).toBe(200);
    expect(calls).toEqual(['firstRateLimit', 'secondRateLimit', 'ownMiddleware', 'handler']);
  });
});
