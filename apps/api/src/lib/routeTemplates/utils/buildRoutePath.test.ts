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

  it('includes the submodel on single delete and omits {id} on top-level many actions', () => {
    expect(
      buildRoutePath(
        resolveRouteArgs('delete', { model: Modules.organization, submodel: Modules.contact }),
      ),
    ).toBe('/{id}/contact');
    expect(
      buildRoutePath(
        resolveRouteArgs('action', { model: Modules.organization, action: 'sync', many: true }),
      ),
    ).toBe('/sync');
  });
});
