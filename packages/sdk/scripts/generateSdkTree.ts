#!/usr/bin/env bun
/**
 * Generates `packages/sdk/src/generated/sdkTree.gen.ts` from `openapi.gen.json`,
 * organizing every stamped route into a versioned module-rooted `sdk` tree:
 *   - `sdk.v1[module][op]` / `sdk.v1[module][submodel][op]` (explicit version)
 *   - `sdk[module][op]` / `sdk[module][submodel][op]` (resolves directly to latest version)
 *   - `sdk[namespace][module][op]` (unversioned namespaces stamped via `x-namespace`, e.g. `admin`)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRouteNamespace, type RouteNamespace } from '@template/shared/utils/routeNamespaces';

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head' | 'options';

type OpenApiOperation = {
  operationId?: string;
  'x-module'?: string;
  'x-submodel'?: string;
  'x-operation'?: string;
  'x-many'?: boolean;
  'x-namespace'?: RouteNamespace;
  'x-version'?: string;
  'x-public'?: boolean;
  'x-static'?: boolean;
};

type OpenApiSpec = {
  paths?: Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>;
};

type TreeLeaf = {
  kind: 'leaf';
  operationId: string;
  queryKeyName?: string;
  static?: true;
};

type TreeBranch = {
  kind: 'branch';
  children: Map<string, TreeNode>;
};

type TreeNode = TreeLeaf | TreeBranch;

const HTTP_METHODS: readonly HttpMethod[] = [
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
];

const RESERVED_LEAF_KEYS = new Set(['fn', 'queryKey', 'static']);
const VERSION_KEY_PATTERN = /^v(\d+)$/;
const VALID_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const sdkDir = join(import.meta.dir, '..');
const openApiPath = join(sdkDir, 'openapi.gen.json');
const outputPath = join(sdkDir, 'src/generated/sdkTree.gen.ts');

const spec = JSON.parse(readFileSync(openApiPath, 'utf8')) as OpenApiSpec;

const versionTrees = new Map<string, TreeBranch>();
const namespaceTrees = new Map<RouteNamespace, TreeBranch>();
const sdkImports = new Set<string>();
const queryKeyImports = new Set<string>();

const getOrCreateBranch = (map: Map<string, TreeBranch>, key: string): TreeBranch => {
  let branch = map.get(key);
  if (!branch) {
    branch = { kind: 'branch', children: new Map() };
    map.set(key, branch);
  }
  return branch;
};

const insertLeaf = (
  targetRoot: TreeBranch,
  segments: readonly string[],
  leaf: TreeLeaf,
  allowOverwrite = false,
) => {
  let cursor = targetRoot;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    const existing = cursor.children.get(seg);
    if (!existing) {
      const branch: TreeBranch = { kind: 'branch', children: new Map() };
      cursor.children.set(seg, branch);
      cursor = branch;
    } else if (existing.kind === 'leaf') {
      throw new Error(
        `SDK tree clash at '${segments.slice(0, i + 1).join('.')}': already a leaf (${existing.operationId}), cannot nest ${leaf.operationId}`,
      );
    } else {
      cursor = existing;
    }
  }

  const finalSeg = segments[segments.length - 1];
  const existing = cursor.children.get(finalSeg);
  if (existing && !(allowOverwrite && existing.kind === 'leaf')) {
    const detail =
      existing.kind === 'leaf' ? `duplicate leaf (${existing.operationId})` : 'already a branch';
    throw new Error(
      `SDK tree clash at '${segments.join('.')}': ${detail}, cannot add ${leaf.operationId}`,
    );
  }
  cursor.children.set(finalSeg, leaf);
};

const mergeBranchInto = (source: TreeBranch, target: TreeBranch, prefix: string[] = []) => {
  for (const [key, node] of source.children.entries()) {
    if (node.kind === 'leaf') {
      insertLeaf(target, [...prefix, key], node, true);
    } else {
      mergeBranchInto(node, target, [...prefix, key]);
    }
  }
};

for (const [pathKey, pathItem] of Object.entries(spec.paths ?? {})) {
  for (const method of HTTP_METHODS) {
    const op = pathItem[method];
    if (!op?.operationId) continue;

    const { operationId } = op;
    const xModule = op['x-module'];
    const xOperation = op['x-operation'];
    const xSubmodel = op['x-submodel'];
    const xMany = op['x-many'] === true;
    const xNamespace = op['x-namespace'];
    const xVersion = op['x-version'];
    const xPublic = op['x-public'] === true;
    const xStatic = op['x-static'] === true;

    if (!xModule || !xOperation) {
      throw new Error(
        `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) is missing x-module or x-operation stamp`,
      );
    }
    if (VERSION_KEY_PATTERN.test(xModule)) {
      throw new Error(
        `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) uses reserved version module name '${xModule}'`,
      );
    }

    const opKey = xMany ? `${xOperation}Many` : xOperation;
    const segments = xSubmodel ? [xModule, xSubmodel, opKey] : [xModule, opKey];

    for (const seg of segments) {
      if (RESERVED_LEAF_KEYS.has(seg)) {
        throw new Error(
          `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) uses reserved leaf key '${seg}'`,
        );
      }
      if (!VALID_IDENTIFIER.test(seg)) {
        throw new Error(
          `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) produces invalid sdk identifier '${seg}'`,
        );
      }
    }

    if (xStatic && !xPublic) {
      throw new Error(
        `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}): x-static cannot be set on non-public routes`,
      );
    }

    let queryKeyName: string | undefined;
    if (method === 'get') {
      queryKeyName = `${operationId}QueryKey`;
      queryKeyImports.add(queryKeyName);
    } else if (xStatic) {
      throw new Error(
        `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) sets x-static on a non-GET route`,
      );
    }

    sdkImports.add(operationId);
    const leaf: TreeLeaf = {
      kind: 'leaf',
      operationId,
      queryKeyName,
      ...(xStatic ? { static: true as const } : {}),
    };

    if (xNamespace !== undefined) {
      if (
        !isRouteNamespace(xNamespace) ||
        VERSION_KEY_PATTERN.test(xNamespace) ||
        RESERVED_LEAF_KEYS.has(xNamespace) ||
        !VALID_IDENTIFIER.test(xNamespace)
      ) {
        throw new Error(
          `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) uses invalid x-namespace '${String(xNamespace)}'`,
        );
      }
      insertLeaf(getOrCreateBranch(namespaceTrees, xNamespace), segments, leaf);
    } else {
      if (!xVersion || !VERSION_KEY_PATTERN.test(xVersion)) {
        throw new Error(
          `OpenAPI route ${method.toUpperCase()} ${pathKey} (${operationId}) is missing a valid x-version stamp`,
        );
      }
      insertLeaf(getOrCreateBranch(versionTrees, xVersion), segments, leaf);
    }
  }
}

for (const ns of namespaceTrees.keys()) {
  for (const [version, branch] of versionTrees.entries()) {
    if (branch.children.has(ns)) {
      throw new Error(
        `SDK tree top-level clash: namespace '${ns}' collides with module '${ns}' in ${version}`,
      );
    }
  }
}

const renderBranch = (branch: TreeBranch, indent: string): string => {
  const entries = [...branch.children.entries()].sort(([a], [b]) => a.localeCompare(b));
  return entries
    .map(([key, node]) => {
      if (node.kind === 'leaf') {
        const fields = [`fn: ${node.operationId}`];
        if (node.queryKeyName) fields.push(`queryKey: ${node.queryKeyName}`);
        if (node.static) fields.push('static: true');
        return `${indent}${key}: { ${fields.join(', ')} },`;
      }
      return `${indent}${key}: {\n${renderBranch(node, `${indent}  `)}\n${indent}},`;
    })
    .join('\n');
};

const sortedVersions = [...versionTrees.keys()].sort((a, b) => {
  const aNum = Number(a.match(VERSION_KEY_PATTERN)?.[1] ?? 0);
  const bNum = Number(b.match(VERSION_KEY_PATTERN)?.[1] ?? 0);
  return aNum - bNum;
});

const sortedNamespaces = [...namespaceTrees.keys()].sort((a, b) => a.localeCompare(b));
const sortedQueryKeyImports = [...queryKeyImports].sort((a, b) => a.localeCompare(b));
const sortedSdkImports = [...sdkImports].sort((a, b) => a.localeCompare(b));

const versionDecls = sortedVersions.map(
  (version) =>
    `const ${version} = {\n${renderBranch(versionTrees.get(version)!, '  ')}\n} as const;\n`,
);

const sdkEntries: string[] = [];
if (sortedVersions.length === 1) {
  sdkEntries.push(`  ...${sortedVersions[0]},`);
} else if (sortedVersions.length > 1) {
  const latestTree: TreeBranch = { kind: 'branch', children: new Map() };
  for (const version of sortedVersions) {
    mergeBranchInto(versionTrees.get(version)!, latestTree);
  }
  sdkEntries.push(renderBranch(latestTree, '  '));
}

for (const version of sortedVersions) {
  sdkEntries.push(`  ${version},`);
}
for (const ns of sortedNamespaces) {
  sdkEntries.push(`  ${ns}: {\n${renderBranch(namespaceTrees.get(ns)!, '    ')}\n  },`);
}

const content = [
  '// This file is auto-generated by scripts/generateSdkTree.ts',
  '',
  `import { ${sortedQueryKeyImports.join(', ')} } from './@tanstack/react-query.gen';`,
  `import { ${sortedSdkImports.join(', ')} } from './sdk.gen';`,
  '',
  ...versionDecls,
  'export const sdk = {',
  ...sdkEntries,
  '} as const;',
  '',
].join('\n');

writeFileSync(outputPath, content);
