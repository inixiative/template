import { describe, expect, it } from 'bun:test';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { Modules } from '#/modules/modules';

describe('resolveRouteArgs', () => {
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

    expect(resolveRouteArgs('update', { model: Modules.organization }).hasId).toBe(true);
    expect(resolveRouteArgs('update', { model: Modules.organization, many: true }).hasId).toBe(
      false,
    );
    expect(
      resolveRouteArgs('update', {
        model: Modules.organization,
        submodel: Modules.contact,
        many: true,
      }).hasId,
    ).toBe(true);

    expect(resolveRouteArgs('delete', { model: Modules.organization }).hasId).toBe(true);
    expect(resolveRouteArgs('delete', { model: Modules.organization, many: true }).hasId).toBe(
      false,
    );

    expect(resolveRouteArgs('action', { model: Modules.organization, action: 'sync' }).hasId).toBe(
      true,
    );
    expect(
      resolveRouteArgs('action', { model: Modules.organization, action: 'sync', many: true }).hasId,
    ).toBe(false);
  });

  it('derives operationId from operation or custom action and omits raw skipId', () => {
    const createCustom = resolveRouteArgs('create', {
      model: Modules.organization,
      action: 'import',
      skipId: true,
    });
    expect(createCustom.operationId).toBe('organizationImport');
    expect('skipId' in createCustom).toBe(false);

    const manyAction = resolveRouteArgs('action', {
      model: Modules.organization,
      action: 'sync',
      many: true,
    });
    expect(manyAction.operationId).toBe('organizationSyncMany');
  });
});
