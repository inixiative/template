import { describe, expect, it } from 'bun:test';
import type { RouteArgs } from '#/lib/routeTemplates/types';
import { buildOperationId } from '#/lib/routeTemplates/utils/buildOperationId';

describe('buildOperationId', () => {
  it('derives camelCase operation IDs from model, action, plurality, submodel, and prefixes', () => {
    expect(buildOperationId({ model: 'project', action: 'read' })).toBe('projectRead');
    expect(
      buildOperationId({ model: 'organization', action: 'read', submodel: 'token', many: true }),
    ).toBe('organizationReadManyTokens');
    expect(buildOperationId({ model: 'user', action: 'read', admin: true })).toBe('adminUserRead');
    expect(buildOperationId({ model: 'job', action: 'run', internal: true })).toBe(
      'internalJobRun',
    );
  });

  it('strips path parameter placeholders from action segments', () => {
    expect(buildOperationId({ model: 'access', action: 'events/{resourceId}/{signetId}' })).toBe(
      'accessEvents',
    );
    expect(buildOperationId({ model: 'access', action: 'thread/{signetId}/{threadId}' })).toBe(
      'accessThread',
    );
    expect(buildOperationId({ model: 'access', action: 'gateway/{bindingId}/v1/messages' })).toBe(
      'accessGatewayV1Messages',
    );
    expect(
      buildOperationId({
        model: 'access',
        action: 'gateway/{bindingId}/v1beta/models/{modelAction}',
      }),
    ).toBe('accessGatewayV1BetaModels');
  });

  it('excludes operationId from RouteArgs so callers cannot override derived IDs', () => {
    expect<'operationId' extends keyof RouteArgs ? never : true>(true).toBe(true);
  });
});
