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
  const makeControllerPath = resolve(import.meta.dirname, './makeController.ts');
  for (const [name, dir, source, path] of [
    ['aResource', spaceRoutes, 'spaceRead', '/{id}'],
    ['zBriefing', authProviderRoutes, 'authProviderReadMany', '/dashboard'],
    ['aGeneric', authProviderRoutes, 'authProviderReadMany', '/{a}/{child}'],
    ['zAction', authProviderRoutes, 'authProviderReadMany', '/{z}/detail'],
    ['wildcard', authProviderRoutes, 'authProviderReadMany', '/*'],
    ['aPrefixWildcard', authProviderRoutes, 'authProviderReadMany', '/foo/*'],
    ['zExact', authProviderRoutes, 'authProviderReadMany', '/foo'],
  ] as const) {
    const routeFile = resolve(moduleDir, 'routes', `${name}.ts`);
    writeFileSync(
      routeFile,
      `import { ${source}Route } from ${JSON.stringify(resolve(dir, `${source}.ts`))}; export const ${name}Route = { ...${source}Route, path: ${JSON.stringify(path)} };`,
    );
    writeFileSync(
      resolve(moduleDir, 'controllers', `${name}.ts`),
      `import { makeController } from ${JSON.stringify(makeControllerPath)}; import { ${name}Route } from ${JSON.stringify(routeFile)}; export const ${name}Controller = makeController(${name}Route, (c) => c.json({ route: ${JSON.stringify(name)} }) as never);`,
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

  it('refuses a raw controller or a controller built for a different route', async () => {
    const badDir = mkdtempSync(resolve(tmpdir(), 'route-bad-controller-'));
    try {
      mkdirSync(resolve(badDir, 'routes'));
      mkdirSync(resolve(badDir, 'controllers'));
      const routeSource = resolve(
        import.meta.dirname,
        '../../modules/organization/routes/organizationCreate.ts',
      );
      const otherRouteSource = resolve(
        import.meta.dirname,
        '../../modules/authProvider/routes/authProviderReadMany.ts',
      );
      const makeControllerPath = resolve(import.meta.dirname, './makeController.ts');

      writeFileSync(
        resolve(badDir, 'routes', 'badCreate.ts'),
        `export { organizationCreateRoute as badCreateRoute } from ${JSON.stringify(routeSource)};`,
      );
      writeFileSync(
        resolve(badDir, 'controllers', 'badCreate.ts'),
        `export const badCreateController = (c: { json: (v: unknown) => Response }) => c.json({ ok: true });`,
      );

      const { app: rawRouter } = createTestApp();
      await expect(autoRegisterRoutes(rawRouter, badDir)).rejects.toThrow(
        'badCreateController must be built with makeController(badCreateRoute, handler)',
      );

      writeFileSync(
        resolve(badDir, 'controllers', 'badCreate.ts'),
        `import { makeController } from ${JSON.stringify(makeControllerPath)}; import { authProviderReadManyRoute } from ${JSON.stringify(otherRouteSource)}; export const badCreateController = makeController(authProviderReadManyRoute, (c) => c.json({ ok: true }) as never);`,
      );

      const { app: mismatchedRouter } = createTestApp();
      await expect(autoRegisterRoutes(mismatchedRouter, badDir)).rejects.toThrow(
        'badCreateController must be built with makeController(badCreateRoute, handler)',
      );
    } finally {
      rmSync(badDir, { recursive: true, force: true });
    }
  });
});
