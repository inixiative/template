import { describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates/read';
import { readLensSourcesRoute } from '#/lib/routeTemplates/readLensSources';
import { Modules } from '#/modules/modules';

const itemSchema = z.object({ id: z.string() });

describe('readLensSourcesRoute', () => {
  it('derives an owner submodel sources route from a paginated list route without attaching searchFields or orderBy', () => {
    const listRoute = readRoute({
      model: Modules.organization,
      submodel: Modules.communicationLog,
      submodelPermission: 'read',
      many: true,
      paginate: true,
      filterLens: { parent: lensFor('CommunicationLog') },
      responseSchema: itemSchema,
    });

    const sourcesRoute = readLensSourcesRoute(listRoute);
    expect(sourcesRoute.operationId).toBe('organizationReadLensSourcesCommunicationLog');
    expect(sourcesRoute.path).toBe('/{id}/communicationLog/readLensSources');
    expect(sourcesRoute.sourcesLens).toBe(listRoute.filterLens);
    expect('filterLens' in sourcesRoute).toBe(false);
    expect(sourcesRoute.submodelPermission).toBe('read');
    const queryShape = (sourcesRoute.request?.query as z.ZodObject<z.ZodRawShape>)?.shape ?? {};
    expect(queryShape).not.toHaveProperty('searchFields');
    expect(queryShape).not.toHaveProperty('orderBy');
    expect(queryShape).not.toHaveProperty('page');
  });

  it('derives an admin sources route with skipId, admin: true, and a single admin tag', () => {
    const listRoute = readRoute({
      model: Modules.communicationLog,
      many: true,
      paginate: true,
      admin: true,
      filterLens: { parent: lensFor('CommunicationLog') },
      responseSchema: itemSchema,
    });

    const sourcesRoute = readLensSourcesRoute(listRoute);
    expect(sourcesRoute.operationId).toBe('adminCommunicationLogReadLensSources');
    expect(sourcesRoute.path).toBe('/readLensSources');
    expect(sourcesRoute.admin).toBe(true);
    expect(sourcesRoute.tags).toEqual(['admin', 'communicationLog']);
    expect(Boolean(sourcesRoute.hasId)).toBe(false);
    expect(sourcesRoute.sourcesLens).toBe(listRoute.filterLens);
  });

  it('preserves hasId and single admin tag on admin submodel list routes', () => {
    const listRoute = readRoute({
      model: Modules.organization,
      submodel: Modules.communicationLog,
      many: true,
      paginate: true,
      admin: true,
      filterLens: { parent: lensFor('CommunicationLog') },
      responseSchema: itemSchema,
    });

    const sourcesRoute = readLensSourcesRoute(listRoute);
    expect(sourcesRoute.operationId).toBe('adminOrganizationReadLensSourcesCommunicationLog');
    expect(sourcesRoute.path).toBe('/{id}/communicationLog/readLensSources');
    expect(Boolean(sourcesRoute.hasId)).toBe(true);
    expect(sourcesRoute.tags).toEqual(['admin', 'communicationLog']);
  });

  it('forwards internal authorization without duplicating the internal tag', () => {
    const listRoute = readRoute({
      model: Modules.communicationLog,
      many: true,
      paginate: true,
      internal: true,
      filterLens: { parent: lensFor('CommunicationLog') },
      responseSchema: itemSchema,
    });

    const sourcesRoute = readLensSourcesRoute(listRoute);
    expect(sourcesRoute.internal).toBe(true);
    expect(sourcesRoute.tags).toEqual(['internal', 'communicationLog']);
    expect(Boolean(sourcesRoute.hasId)).toBe(false);
  });

  it('forwards requireRecentTwoFactor and forbid from the list route', () => {
    const listRoute = readRoute({
      model: Modules.organization,
      submodel: Modules.communicationLog,
      submodelPermission: 'read',
      requireRecentTwoFactor: true,
      forbid: { tokens: true },
      many: true,
      paginate: true,
      filterLens: { parent: lensFor('CommunicationLog') },
      responseSchema: itemSchema,
    });

    const sourcesRoute = readLensSourcesRoute(listRoute);
    expect(sourcesRoute.requireRecentTwoFactor).toBe(true);
    expect(sourcesRoute.forbid?.tokens).toBe(true);
  });

  it('preserves skipId on /me submodel routes', () => {
    const listRoute = readRoute({
      model: Modules.me,
      submodel: Modules.communicationLog,
      submodelPermission: 'read',
      many: true,
      skipId: true,
      paginate: true,
      filterLens: { parent: lensFor('CommunicationLog') },
      responseSchema: itemSchema,
    });

    const sourcesRoute = readLensSourcesRoute(listRoute);
    expect(sourcesRoute.operationId).toBe('meReadLensSourcesCommunicationLog');
    expect(sourcesRoute.path).toBe('/communicationLog/readLensSources');
    expect(Boolean(sourcesRoute.hasId)).toBe(false);
  });

  it('refuses a selfAuthorized list route', () => {
    const listRoute = readRoute({
      model: Modules.organization,
      submodel: Modules.project,
      selfAuthorized: 'organizationReadManyProjects',
      many: true,
      paginate: true,
      filterLens: { parent: lensFor('Project') },
      responseSchema: itemSchema,
    });

    expect(() => readLensSourcesRoute(listRoute)).toThrow('selfAuthorized');
  });
});
