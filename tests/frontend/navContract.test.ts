import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { navConfig as adminNavConfig } from '../../apps/admin/app/config/nav';
import { navConfig as superadminNavConfig } from '../../apps/superadmin/app/config/nav';
import { navConfig as webNavConfig } from '../../apps/web/app/config/nav';
import { findRoute } from '../../packages/ui/src/lib/findRoute';
import { flattenNavPaths } from '../flattenNavPaths';

const fetchRouteTargetsFromRouteTree = (filePath: string): Set<string> => {
  const source = readFileSync(filePath, 'utf8');
  const toMatch = source.match(/to:\s*([\s\S]*?)\n\s*id:/);
  if (!toMatch) return new Set();
  const targets = Array.from(toMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
  return new Set(targets);
};

const normalizeNavPath = (path: string): string =>
  path.replace(/:([A-Za-z0-9_]+)/g, (_, param: string) => `$${param}`);

describe('frontend nav contract', () => {
  it('web nav paths resolve to generated route targets', () => {
    const routeTargets = fetchRouteTargetsFromRouteTree(
      resolve(process.cwd(), 'apps/web/app/routeTree.gen.ts'),
    );
    const navPaths = flattenNavPaths([
      ...webNavConfig.user,
      ...webNavConfig.organization,
      ...webNavConfig.space,
    ]);

    // Deduplicate paths (same path can appear in multiple contexts)
    const uniquePaths = [...new Set(navPaths)];
    const invalid = uniquePaths.filter((path) => !routeTargets.has(normalizeNavPath(path)));
    expect(invalid).toEqual([]);
  });

  it('admin nav paths resolve to generated route targets', () => {
    const routeTargets = fetchRouteTargetsFromRouteTree(
      resolve(process.cwd(), 'apps/admin/app/routeTree.gen.ts'),
    );
    const navPaths = flattenNavPaths([
      ...adminNavConfig.user,
      ...adminNavConfig.organization,
      ...adminNavConfig.space,
    ]);

    // Deduplicate paths (same path can appear in multiple contexts)
    const uniquePaths = [...new Set(navPaths)];
    const invalid = uniquePaths.filter((path) => !routeTargets.has(normalizeNavPath(path)));
    expect(invalid).toEqual([]);
  });

  it('superadmin nav paths resolve to generated route targets', () => {
    const routeTargets = fetchRouteTargetsFromRouteTree(
      resolve(process.cwd(), 'apps/superadmin/app/routeTree.gen.ts'),
    );
    const invalid = flattenNavPaths(superadminNavConfig.user).filter(
      (path) => !routeTargets.has(normalizeNavPath(path)),
    );
    expect(invalid).toEqual([]);
  });

  it('findRoute resolves /projects, /projects/:id, /projects/:id/settings, and /projects/:id/integrations across web, admin, and superadmin', () => {
    const projectPaths = [
      '/projects',
      '/projects/123',
      '/projects/123/settings',
      '/projects/123/integrations',
    ];

    for (const navConfig of [webNavConfig, adminNavConfig]) {
      for (const contextType of ['user', 'organization', 'space'] as const) {
        for (const path of projectPaths) {
          const match = findRoute(path, navConfig, contextType);
          expect(match).not.toBeNull();
          if (path !== '/projects') {
            expect(match?.params.id).toBe('123');
            expect(match?.item.alias).toBe(true);
          }
        }
      }
    }

    for (const path of projectPaths) {
      const match = findRoute(path, superadminNavConfig, 'user');
      expect(match).not.toBeNull();
      if (path !== '/projects') {
        expect(match?.params.id).toBe('123');
        expect(match?.item.alias).toBe(true);
      }
    }
  });
});
