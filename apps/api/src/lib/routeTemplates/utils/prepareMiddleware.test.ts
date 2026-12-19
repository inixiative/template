import { describe, expect, it } from 'bun:test';
import type { RouteConfig } from '@hono/zod-openapi';
import type { MiddlewareHandler } from 'hono';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { prepareMiddleware } from '#/lib/routeTemplates/utils/prepareMiddleware';
import { meResourceMiddleware } from '#/middleware/resources/meResourceMiddleware';
import { Modules } from '#/modules/modules';
import { createTestApp } from '#tests/createTestApp';
import { get } from '#tests/utils/request';

const firstRateLimit: MiddlewareHandler = async (_c, next) => next();
const secondRateLimit: MiddlewareHandler = async (_c, next) => next();
const routeOwnMiddleware: MiddlewareHandler = async (_c, next) => next();

const prepareMiddlewareFor = (args: Partial<RouteArgs>, operationId = 'organizationRead') =>
  prepareMiddleware(
    { model: Modules.organization, middleware: [routeOwnMiddleware], ...args },
    { skipId: false, operationId, route: () => ({}) as RouteConfig },
  );

describe('prepareMiddleware ordering', () => {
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
      submodelPermission: 'create',
    });

    expect(submodelChain).toHaveLength(publicChain.length + 1);
    expect(submodelChain.at(-1)).toBe(routeOwnMiddleware);
  });

  it('orders meResource -> routeConfig -> forbid -> rateLimits -> authorization -> middleware', () => {
    const chain = prepareMiddleware(
      {
        model: Modules.me,
        forbid: { tokens: true },
        rateLimits: [firstRateLimit, secondRateLimit],
        permission: 'read',
        middleware: [routeOwnMiddleware],
      },
      { skipId: true, operationId: 'meRead', route: () => ({}) as RouteConfig },
    );

    // meResource (0) -> routeConfigSetter (1) -> forbid (2) -> firstRateLimit (3) -> secondRateLimit (4) -> permission (5) -> routeOwnMiddleware (6)
    expect(chain.indexOf(meResourceMiddleware)).toBe(0);
    expect(chain.indexOf(firstRateLimit)).toBe(3);
    expect(chain.indexOf(secondRateLimit)).toBe(4);
    expect(chain.indexOf(routeOwnMiddleware)).toBe(6);
    expect(chain).toHaveLength(7);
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
      {
        model: Modules.organization,
        forbid: { tokens: true },
        rateLimits: [trackedFirstLimit, trackedSecondLimit],
        public: true,
        middleware: [trackedOwn],
      },
      { skipId: true, operationId: 'organizationRead', route: () => ({}) as RouteConfig },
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
