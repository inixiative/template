#!/usr/bin/env bun
/**
 * Detector for the no-lodash-or-es-toolkit-compat CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noLodashOrEsToolkitCompat.ts [root]
 *
 * Bans:
 * - `lodash`, `lodash/*`, `lodash.*`, `lodash-es`, `lodash-es/*`, `es-toolkit/compat`, and
 *   `es-toolkit/compat/*` in any source import/export/require/dynamic-import or `package.json`.
 * - Importing `isEqual` directly from `es-toolkit` (use `isEqualValue` from
 *   `@template/shared/utils/isEqualValue` instead so Prisma `Decimal` and `Buffer`/`Uint8Array`
 *   compare by value).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { lineAt, parseTsxSource } from './tsAst';

const root = process.argv[2] ?? process.cwd();

const FORBIDDEN_SPECIFIER =
  /^(?:lodash(?:[./].*)?|lodash-es(?:\/.*)?|es-toolkit\/compat(?:\/.*)?)$/;
const CODE_EXT = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const SCAN_DIRS = ['apps', 'packages', 'init', 'scripts', 'tests'];

type Finding = { file: string; line: number; detail: string };
const findings: Finding[] = [];

const walk = (dir: string, out: string[]) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = join(dir, entry.name);
    const rel = relative(root, full);
    if (rel === 'scripts/ci/rule-violations' || rel.startsWith('scripts/ci/rule-violations/'))
      continue;
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
};

const files: string[] = [];
const rootPkg = join(root, 'package.json');
if (existsSync(rootPkg)) files.push(rootPkg);
for (const dir of SCAN_DIRS) {
  const full = join(root, dir);
  if (existsSync(full)) walk(full, files);
}

const checkSpecifier = (
  file: string,
  source: string,
  sf: ts.SourceFile,
  node: ts.Node,
  spec: string,
) => {
  if (FORBIDDEN_SPECIFIER.test(spec)) {
    findings.push({
      file,
      line: lineAt(source, node.getStart(sf)),
      detail: `forbidden import "${spec}" (use es-toolkit core or @template/shared/utils instead)`,
    });
  }
};

for (const abs of files) {
  const rel = relative(root, abs);
  if (abs.endsWith('/package.json') || rel === 'package.json') {
    const raw = readFileSync(abs, 'utf8');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      continue;
    }
    for (const section of [
      'dependencies',
      'devDependencies',
      'peerDependencies',
      'optionalDependencies',
    ]) {
      const deps = parsed[section];
      if (!deps || typeof deps !== 'object') continue;
      for (const name of Object.keys(deps as Record<string, unknown>)) {
        if (
          FORBIDDEN_SPECIFIER.test(name) ||
          name === '@types/lodash' ||
          name === '@types/lodash-es'
        ) {
          findings.push({
            file: rel,
            line: 1,
            detail: `forbidden package.json dependency "${name}" in ${section}`,
          });
        }
      }
    }
    continue;
  }

  if (!CODE_EXT.test(abs) || abs.endsWith('.d.ts')) continue;
  const source = readFileSync(abs, 'utf8');
  if (!source.includes('lodash') && !source.includes('es-toolkit')) continue;

  const sf = parseTsxSource(rel, source);
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      checkSpecifier(rel, source, sf, node, spec);
      if (
        spec === 'es-toolkit' &&
        rel !== 'packages/shared/src/utils/isEqualValue.ts' &&
        node.importClause?.namedBindings &&
        ts.isNamedImports(node.importClause.namedBindings)
      ) {
        for (const el of node.importClause.namedBindings.elements) {
          if ((el.propertyName ?? el.name).text === 'isEqual') {
            findings.push({
              file: rel,
              line: lineAt(source, el.getStart(sf)),
              detail:
                'do not import isEqual from es-toolkit directly; use isEqualValue from @template/shared/utils/isEqualValue',
            });
          }
        }
      }
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      checkSpecifier(rel, source, sf, node, node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.arguments.length >= 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      const isDynImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      if (isRequire || isDynImport) {
        checkSpecifier(rel, source, sf, node, node.arguments[0].text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

if (findings.length > 0) {
  console.error('Found forbidden lodash, es-toolkit/compat, or direct es-toolkit isEqual usage:');
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line} — ${f.detail}`);
  }
  process.exit(1);
}

console.log('No lodash, es-toolkit/compat, or direct es-toolkit isEqual usage found.');
