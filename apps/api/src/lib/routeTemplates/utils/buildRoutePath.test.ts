import { describe, expect, it } from 'bun:test';
import { buildRoutePath } from '#/lib/routeTemplates/utils/buildRoutePath';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { Modules } from '#/modules/modules';

describe('buildRoutePath', () => {
  it('an action on a submodel collection sits under the pluralized submodel', () => {
    expect(
      buildRoutePath(
        resolveRouteArgs('action', {
          model: Modules.organization,
          submodel: Modules.segment,
          action: 'reach',
        }),
      ),
    ).toBe('/{id}/segments/reach');
    expect(
      buildRoutePath(
        resolveRouteArgs('action', {
          model: Modules.me,
          submodel: Modules.segment,
          action: 'reach',
          skipId: true,
        }),
      ),
    ).toBe('/segments/reach');
  });

  it('an action without a submodel keeps its bare shape', () => {
    expect(
      buildRoutePath(resolveRouteArgs('action', { model: Modules.user, action: 'redact' })),
    ).toBe('/{id}/redact');
    expect(
      buildRoutePath(
        resolveRouteArgs('action', { model: Modules.me, action: 'redact', skipId: true }),
      ),
    ).toBe('/redact');
  });

  it('computes hasId consistently across create, read, update, delete, and action', () => {
    expect(resolveRouteArgs('create', { model: Modules.organization }).hasId).toBe(false);
    expect(
      resolveRouteArgs('create', { model: Modules.organization, submodel: Modules.contact }).hasId,
    ).toBe(true);
    expect(
      resolveRouteArgs('create', {
        model: Modules.me,
        submodel: Modules.contact,
        skipId: true,
      }).hasId,
    ).toBe(false);
    expect(resolveRouteArgs('read', { model: Modules.organization }).hasId).toBe(true);
    expect(resolveRouteArgs('read', { model: Modules.organization, many: true }).hasId).toBe(false);
    expect(
      resolveRouteArgs('read', {
        model: Modules.organization,
        submodel: Modules.contact,
        many: true,
      }).hasId,
    ).toBe(true);
    expect(resolveRouteArgs('delete', { model: Modules.organization }).hasId).toBe(true);
    expect(resolveRouteArgs('delete', { model: Modules.organization, many: true }).hasId).toBe(
      false,
    );
    expect(
      resolveRouteArgs('action', { model: Modules.organization, action: 'sync', many: true }).hasId,
    ).toBe(false);
  });
});
