import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { toOpenApi } from '#/lib/routeTemplates/utils';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import { authProviderReadManyRoute } from '#/modules/authProvider/routes/authProviderReadMany';
import { createTestApp } from '#tests/createTestApp';

const moduleDir = mkdtempSync(resolve(tmpdir(), 'route-order-'));
mkdirSync(resolve(moduleDir, 'routes'));
mkdirSync(resolve(moduleDir, 'controllers'));

beforeAll(() => {
  const spaceRoutes = resolve(import.meta.dirname, '../../modules/space/routes');
  const authProviderRoutes = resolve(import.meta.dirname, '../../modules/authProvider/routes');
  for (const [name, dir, source, path] of [
    ['aResource', spaceRoutes, 'spaceRead', '/{id}'],
    ['zBriefing', authProviderRoutes, 'authProviderReadMany', '/dashboard'],
    ['aGeneric', authProviderRoutes, 'authProviderReadMany', '/{a}/{child}'],
    ['zAction', authProviderRoutes, 'authProviderReadMany', '/{z}/detail'],
    ['wildcard', authProviderRoutes, 'authProviderReadMany', '/*'],
    ['aPrefixWildcard', authProviderRoutes, 'authProviderReadMany', '/foo/*'],
    ['zExact', authProviderRoutes, 'authProviderReadMany', '/foo'],
  ] as const) {
    writeFileSync(
      resolve(moduleDir, 'routes', `${name}.ts`),
      `import { ${source}Route } from ${JSON.stringify(resolve(dir, `${source}.ts`))}; export const ${name}Route = { ...${source}Route, path: ${JSON.stringify(path)} };`,
    );
    writeFileSync(
      resolve(moduleDir, 'controllers', `${name}.ts`),
      `export const ${name}Controller = c => c.json({ route: ${JSON.stringify(name)} });`,
    );
  }
});

afterAll(() => rmSync(moduleDir, { recursive: true, force: true }));

describe('autoRegisterRoutes', () => {
  it('registers static collection actions before resource routes regardless of file names', async () => {
    const { app: router } = createTestApp();
    await autoRegisterRoutes(router, moduleDir);
    const response = await router.request('/dashboard');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ route: 'zBriefing' });

    const invalidIdResponse = await router.request('/invalid-id');
    expect(invalidIdResponse.status).toBe(400);
    expect(await invalidIdResponse.json()).toMatchObject({
      message: 'id must be a uuidv7 (or pass `?lookup=<field>` to address by another column)',
    });
  });

  it('compares nested path specificity independently of parameter names', async () => {
    const { app: router } = createTestApp();
    await autoRegisterRoutes(router, moduleDir);
    const response = await router.request('/123/detail');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ route: 'zAction' });

    const exactResponse = await router.request('/foo');
    expect(exactResponse.status).toBe(200);
    expect(await exactResponse.json()).toEqual({ route: 'zExact' });
  });

  it('skips a route already mounted by hand, so it registers once and the hand mount serves it', async () => {
    const { app: router } = createTestApp();
    const byHandResponse = { data: [] };
    router.openapi(toOpenApi({ ...authProviderReadManyRoute, path: '/foo' }), (c) =>
      c.json(byHandResponse, 200),
    );

    await autoRegisterRoutes(router, moduleDir);

    const registeredPaths = router.openAPIRegistry.definitions.flatMap((definition) =>
      definition.type === 'route' ? [`${definition.route.method} ${definition.route.path}`] : [],
    );
    expect(registeredPaths.filter((key) => key === 'get /foo')).toHaveLength(1);
    expect(router.routes.filter((route) => route.path === '/foo')).toHaveLength(
      router.routes.filter((route) => route.path === '/dashboard').length,
    );

    const response = await router.request('/foo');
    expect(await response.json()).toEqual(byHandResponse);
  });

  it('refuses to register a deferred create route whose controller bypasses makeController', async () => {
    const bypassDir = mkdtempSync(resolve(tmpdir(), 'deferred-create-bypass-'));
    mkdirSync(resolve(bypassDir, 'routes'));
    mkdirSync(resolve(bypassDir, 'controllers'));
    try {
      const organizationCreatePath = resolve(
        import.meta.dirname,
        '../../modules/organization/routes/organizationCreate.ts',
      );
      writeFileSync(
        resolve(bypassDir, 'routes', 'organizationCreate.ts'),
        `export { organizationCreateRoute } from ${JSON.stringify(organizationCreatePath)};`,
      );
      writeFileSync(
        resolve(bypassDir, 'controllers', 'organizationCreate.ts'),
        `export const organizationCreateController = (c) => c.json({ data: {} }, 201);`,
      );

      const { app: router } = createTestApp();
      await expect(autoRegisterRoutes(router, bypassDir)).rejects.toThrow(
        'uses deferred create authorization and must be wrapped with makeController(route, handler)',
      );
    } finally {
      rmSync(bypassDir, { recursive: true, force: true });
    }
  });
});
