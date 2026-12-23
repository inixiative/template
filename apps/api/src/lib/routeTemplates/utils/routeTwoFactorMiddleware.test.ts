import { describe, expect, it } from 'bun:test';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { routeTwoFactorMiddleware } from '#/lib/routeTemplates/utils/routeTwoFactorMiddleware';
import { validateRouteTwoFactor } from '#/lib/routeTemplates/utils/validateRouteTwoFactor';
import { Modules } from '#/modules/modules';

const resolvedFor = (args: Partial<RouteArgs>, operationId = 'organizationRead') => ({
  ...resolveRouteArgs('read', { model: Modules.organization, ...args }),
  operationId,
});

describe('routeTwoFactorMiddleware & validateRouteTwoFactor', () => {
  it('returns no middleware when requireRecentTwoFactor is omitted', () => {
    expect(routeTwoFactorMiddleware(resolvedFor({ permission: 'read' }))).toEqual([]);
  });

  it('returns one middleware when requireRecentTwoFactor: true is paired with forbid.tokens', () => {
    const routeArgs = resolvedFor({
      forbid: { tokens: true },
      permission: 'read',
      requireRecentTwoFactor: true,
    });
    expect(() => validateRouteTwoFactor(routeArgs)).not.toThrow();
    expect(routeTwoFactorMiddleware(routeArgs)).toHaveLength(1);
  });

  it('refuses invalid requireRecentTwoFactor values', () => {
    expect(() =>
      validateRouteTwoFactor(
        resolvedFor({
          forbid: { tokens: true },
          permission: 'read',
          requireRecentTwoFactor: false as never,
        }),
      ),
    ).toThrow('requireRecentTwoFactor must be true');
    expect(() =>
      validateRouteTwoFactor(
        resolvedFor({
          forbid: { tokens: true },
          permission: 'read',
          requireRecentTwoFactor: undefined,
        }),
      ),
    ).toThrow('requireRecentTwoFactor must be true');
  });

  it('refuses requireRecentTwoFactor combined with public, internal, forbid.jwt, or missing forbid.tokens', () => {
    expect(() =>
      validateRouteTwoFactor(
        resolvedFor({
          forbid: { tokens: true },
          public: true,
          requireRecentTwoFactor: true,
        }),
      ),
    ).toThrow('requireRecentTwoFactor cannot be combined with public');
    expect(() =>
      validateRouteTwoFactor(
        resolvedFor({
          forbid: { tokens: true },
          internal: true,
          requireRecentTwoFactor: true,
        }),
      ),
    ).toThrow('requireRecentTwoFactor cannot be combined with internal');
    expect(() =>
      validateRouteTwoFactor(
        resolvedFor({
          forbid: { tokens: true, jwt: true },
          permission: 'read',
          requireRecentTwoFactor: true,
        }),
      ),
    ).toThrow('requireRecentTwoFactor cannot be combined with forbid.jwt');
    expect(() =>
      validateRouteTwoFactor(
        resolvedFor({
          permission: 'read',
          requireRecentTwoFactor: true,
        }),
      ),
    ).toThrow('requireRecentTwoFactor requires forbid: { tokens: true }');
  });
});
