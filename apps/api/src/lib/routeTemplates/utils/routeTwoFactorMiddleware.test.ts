import { describe, expect, it } from 'bun:test';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { routeTwoFactorMiddleware } from '#/lib/routeTemplates/utils/routeTwoFactorMiddleware';
import { Modules } from '#/modules/modules';

const routeTwoFactorMiddlewareFor = (args: Partial<RouteArgs>, operationId = 'organizationRead') =>
  routeTwoFactorMiddleware({ model: Modules.organization, ...args }, operationId);

describe('routeTwoFactorMiddleware', () => {
  it('returns no middleware when requireRecentTwoFactor is omitted', () => {
    expect(routeTwoFactorMiddlewareFor({ permission: 'read' })).toEqual([]);
  });

  it('returns one middleware when requireRecentTwoFactor: true is paired with forbid.tokens', () => {
    expect(
      routeTwoFactorMiddlewareFor({
        forbid: { tokens: true },
        permission: 'read',
        requireRecentTwoFactor: true,
      }),
    ).toHaveLength(1);
  });

  it('refuses invalid requireRecentTwoFactor values', () => {
    expect(() =>
      routeTwoFactorMiddlewareFor({
        forbid: { tokens: true },
        permission: 'read',
        requireRecentTwoFactor: false as never,
      }),
    ).toThrow('requireRecentTwoFactor must be true');
    expect(() =>
      routeTwoFactorMiddlewareFor({
        forbid: { tokens: true },
        permission: 'read',
        requireRecentTwoFactor: undefined,
      }),
    ).toThrow('requireRecentTwoFactor must be true');
  });

  it('refuses requireRecentTwoFactor combined with public, internal, forbid.jwt, or missing forbid.tokens', () => {
    expect(() =>
      routeTwoFactorMiddlewareFor({
        forbid: { tokens: true },
        public: true,
        requireRecentTwoFactor: true,
      }),
    ).toThrow('requireRecentTwoFactor cannot be combined with public');
    expect(() =>
      routeTwoFactorMiddlewareFor({
        forbid: { tokens: true },
        internal: true,
        requireRecentTwoFactor: true,
      }),
    ).toThrow('requireRecentTwoFactor cannot be combined with internal');
    expect(() =>
      routeTwoFactorMiddlewareFor({
        forbid: { tokens: true, jwt: true },
        permission: 'read',
        requireRecentTwoFactor: true,
      }),
    ).toThrow('requireRecentTwoFactor cannot be combined with forbid.jwt');
    expect(() =>
      routeTwoFactorMiddlewareFor({
        permission: 'read',
        requireRecentTwoFactor: true,
      }),
    ).toThrow('requireRecentTwoFactor requires forbid: { tokens: true }');
  });
});
