#!/usr/bin/env bun
/**
 * Detector for the no-lodash-es-toolkit-compat-or-direct-is-equal CI rule.
 * Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noLodashEsToolkitCompatOrDirectIsEqual.ts [--write-baseline]
 *
 * Bans:
 * 1. Any `lodash`, `lodash-es`, `@types/lodash*`, `lodash.*`, or `es-toolkit/compat*` dependency
 *    (including `npm:` aliases, `overrides`, `resolutions`, and workspace catalogs in `package.json`)
 *    or import/re-export/require/require.resolve/type-import/mock.
 * 2. Non-named imports/re-exports/dynamic loads of `es-toolkit` (so `isEqual` cannot bypass the ban
 *    via `export *`, namespace objects, default imports, `import()`, or `require()`), and any named
 *    `isEqual` import or re-export from `es-toolkit` or its subpaths. `es-toolkit`'s `isEqual`
 *    returns `false` for Prisma `[object Decimal]` and treats `Buffer` and `Uint8Array` as unequal;
 *    use `isEqualValue` from `@inixiative/json-rules` instead.
 */
import ts from 'typescript';
import {
  applyExemptionsAndBaselineThenExit,
  fetchSource,
  lineAt,
  listFiles,
  type Violation,
} from './ciRuleRunner';
import { memberAccessName, parseTsxSource, stringLiteralText, unwrapExpression } from './tsAst';

const CODE_EXTENSION = /\.(?:[cm]?[jt]sx?)$/;
const PACKAGE_JSON_PATTERN = /(^|\/)package\.json$/;
const PACKAGE_DEPENDENCY_SECTIONS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
  'overrides',
  'resolutions',
] as const;

const DIRECT_IS_EQUAL_DETAIL =
  'direct es-toolkit `isEqual` fails on Prisma Decimal and Buffer/Uint8Array; use `isEqualValue` from `@inixiative/json-rules`';
const NAMED_ES_TOOLKIT_ONLY_DETAIL =
  'use named imports/re-exports from `es-toolkit` (no namespace, star, default, require, or dynamic imports) so the `isEqual` ban stays enforced';

const violations: Violation[] = [];

const isForbiddenPackageSpecifier = (specifier: string): boolean =>
  specifier === 'lodash' ||
  specifier.startsWith('lodash/') ||
  specifier.startsWith('lodash.') ||
  specifier === 'lodash-es' ||
  specifier.startsWith('lodash-es/') ||
  specifier === '@types/lodash' ||
  specifier.startsWith('@types/lodash-') ||
  specifier.startsWith('@types/lodash.') ||
  specifier === 'es-toolkit/compat' ||
  specifier.startsWith('es-toolkit/compat/');

const isEsToolkitCoreSpecifier = (specifier: string): boolean =>
  (specifier === 'es-toolkit' || specifier.startsWith('es-toolkit/')) &&
  !isForbiddenPackageSpecifier(specifier);

const parseNpmAliasPackageName = (versionRange: string): string | null => {
  if (!versionRange.startsWith('npm:')) return null;
  const target = versionRange.slice('npm:'.length);
  const versionSeparator = target.startsWith('@') ? target.indexOf('@', 1) : target.indexOf('@');
  return versionSeparator === -1 ? target : target.slice(0, versionSeparator);
};

const lineOfJsonKey = (source: string, key: string): number => {
  const offset = source.indexOf(`"${key}"`);
  return offset === -1 ? 1 : lineAt(source, offset);
};

const scanManifestSection = (
  relativePath: string,
  source: string,
  sectionName: string,
  entries: unknown,
): void => {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return;
  for (const [packageName, rawVersion] of Object.entries(entries as Record<string, unknown>)) {
    if (isForbiddenPackageSpecifier(packageName)) {
      violations.push({
        file: relativePath,
        line: lineOfJsonKey(source, packageName),
        key: `${sectionName}:${packageName}`,
        detail: `forbidden dependency "${packageName}" in ${sectionName}; use es-toolkit core`,
      });
    }
    if (typeof rawVersion === 'string') {
      const aliasedPackage = parseNpmAliasPackageName(rawVersion);
      if (aliasedPackage && isForbiddenPackageSpecifier(aliasedPackage)) {
        violations.push({
          file: relativePath,
          line: lineOfJsonKey(source, packageName),
          key: `${sectionName}:${packageName}:${aliasedPackage}`,
          detail: `forbidden npm alias "${packageName}" -> "${rawVersion}" in ${sectionName}; use es-toolkit core`,
        });
      }
    }
  }
};

const scanPackageJson = (relativePath: string): void => {
  const source = fetchSource(relativePath);
  if (!/lodash|es-toolkit\/compat/.test(source)) return;
  const manifest = JSON.parse(source) as Record<string, unknown>;
  for (const section of PACKAGE_DEPENDENCY_SECTIONS) {
    scanManifestSection(relativePath, source, section, manifest[section]);
  }
  const workspaces = manifest.workspaces;
  if (workspaces && typeof workspaces === 'object' && !Array.isArray(workspaces)) {
    const workspaceConfig = workspaces as Record<string, unknown>;
    scanManifestSection(relativePath, source, 'workspaces.catalog', workspaceConfig.catalog);
    const catalogs = workspaceConfig.catalogs;
    if (catalogs && typeof catalogs === 'object' && !Array.isArray(catalogs)) {
      for (const [catalogName, catalogEntries] of Object.entries(
        catalogs as Record<string, unknown>,
      )) {
        scanManifestSection(
          relativePath,
          source,
          `workspaces.catalogs.${catalogName}`,
          catalogEntries,
        );
      }
    }
  }
};

const moduleLoadKind = (call: ts.CallExpression): 'dynamic' | 'mock' | null => {
  if (call.arguments.length < 1) return null;
  if (call.expression.kind === ts.SyntaxKind.ImportKeyword) return 'dynamic';
  const callee = unwrapExpression(call.expression);
  if (ts.isIdentifier(callee) && callee.text === 'require') return 'dynamic';
  const access = memberAccessName(callee);
  if (!access) return null;
  const receiver = unwrapExpression(access.object);
  if (!ts.isIdentifier(receiver)) return null;
  if (receiver.text === 'require' && access.name === 'resolve') return 'dynamic';
  if (receiver.text === 'mock' && access.name === 'module') return 'mock';
  return null;
};

const scanCodeFile = (relativePath: string): void => {
  const source = fetchSource(relativePath);
  if (!/lodash|es-toolkit/.test(source)) return;
  const sourceFile = parseTsxSource(relativePath, source);

  const recordViolation = (node: ts.Node, key: string, detail: string): void => {
    violations.push({
      file: relativePath,
      line: lineAt(source, node.getStart(sourceFile)),
      key,
      detail,
    });
  };

  const checkForbiddenSpecifier = (specifier: string | null, node: ts.Node): boolean => {
    if (!specifier || !isForbiddenPackageSpecifier(specifier)) return false;
    recordViolation(
      node,
      `specifier:${specifier}`,
      `forbidden import "${specifier}"; use es-toolkit core instead`,
    );
    return true;
  };

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const specifier = stringLiteralText(node.moduleSpecifier);
      if (
        !checkForbiddenSpecifier(specifier, node.moduleSpecifier) &&
        specifier &&
        isEsToolkitCoreSpecifier(specifier)
      ) {
        const bindings = node.importClause?.namedBindings;
        if (node.importClause?.name || !bindings || !ts.isNamedImports(bindings)) {
          recordViolation(node, 'es-toolkit:non-named-import', NAMED_ES_TOOLKIT_ONLY_DETAIL);
        } else {
          for (const element of bindings.elements) {
            if ((element.propertyName?.text ?? element.name.text) === 'isEqual') {
              recordViolation(element, 'es-toolkit:isEqual', DIRECT_IS_EQUAL_DETAIL);
            }
          }
        }
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const specifier = stringLiteralText(node.moduleSpecifier);
      if (
        !checkForbiddenSpecifier(specifier, node.moduleSpecifier) &&
        specifier &&
        isEsToolkitCoreSpecifier(specifier)
      ) {
        if (!node.exportClause || !ts.isNamedExports(node.exportClause)) {
          recordViolation(node, 'es-toolkit:non-named-export', NAMED_ES_TOOLKIT_ONLY_DETAIL);
        } else {
          for (const element of node.exportClause.elements) {
            if ((element.propertyName?.text ?? element.name.text) === 'isEqual') {
              recordViolation(element, 'es-toolkit:isEqual', DIRECT_IS_EQUAL_DETAIL);
            }
          }
        }
      }
    } else if (ts.isExternalModuleReference(node)) {
      const specifier = stringLiteralText(node.expression);
      if (
        !checkForbiddenSpecifier(specifier, node.expression) &&
        specifier &&
        isEsToolkitCoreSpecifier(specifier)
      ) {
        recordViolation(node, 'es-toolkit:require-equals', NAMED_ES_TOOLKIT_ONLY_DETAIL);
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const specifier = stringLiteralText(node.argument.literal);
      if (
        !checkForbiddenSpecifier(specifier, node.argument) &&
        specifier &&
        isEsToolkitCoreSpecifier(specifier)
      ) {
        const qualifierText = node.qualifier?.getText(sourceFile);
        if (!qualifierText || qualifierText === 'isEqual' || qualifierText.startsWith('isEqual.')) {
          recordViolation(node, 'es-toolkit:isEqual', DIRECT_IS_EQUAL_DETAIL);
        }
      }
    } else if (ts.isCallExpression(node)) {
      const kind = moduleLoadKind(node);
      if (kind) {
        const specifier = stringLiteralText(node.arguments[0]);
        if (
          !checkForbiddenSpecifier(specifier, node.arguments[0]) &&
          kind === 'dynamic' &&
          specifier &&
          isEsToolkitCoreSpecifier(specifier)
        ) {
          recordViolation(node, 'es-toolkit:dynamic-load', NAMED_ES_TOOLKIT_ONLY_DETAIL);
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
};

const filesOutsideRuleFixtures = (extension: RegExp): string[] =>
  listFiles(['.'], extension)
    .map((file) => file.replace(/^\.\//, ''))
    .filter((file) => !file.startsWith('scripts/ci/rule-violations/'));

for (const relativePath of filesOutsideRuleFixtures(PACKAGE_JSON_PATTERN)) {
  scanPackageJson(relativePath);
}

for (const relativePath of filesOutsideRuleFixtures(CODE_EXTENSION)) {
  scanCodeFile(relativePath);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-lodash-es-toolkit-compat-or-direct-is-equal',
  violations,
  failureExplanationLines: [
    'Forbidden lodash, es-toolkit/compat, or direct es-toolkit isEqual usage found:',
    '  Use named imports from es-toolkit core and `isEqualValue` from `@inixiative/json-rules` instead (docs/claude/STYLE.md).',
  ],
  passMessage: 'No lodash, es-toolkit/compat, or direct es-toolkit isEqual usage found.',
});
