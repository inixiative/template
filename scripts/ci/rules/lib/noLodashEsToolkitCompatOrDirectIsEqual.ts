#!/usr/bin/env bun
/**
 * Detector for the no-lodash-es-toolkit-compat-or-direct-is-equal CI rule.
 * Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noLodashEsToolkitCompatOrDirectIsEqual.ts [--write-baseline]
 *
 * Bans:
 * 1. Any `lodash`, `lodash-es`, `@types/lodash*`, `lodash.*`, or `es-toolkit/compat*` dependency
 *    (including `npm:` aliases in `package.json`) or import/re-export/require/type-import/mock.
 * 2. Direct `isEqual` usage from `es-toolkit` or any `es-toolkit/*` subpath (named import,
 *    re-export, namespace access, dynamic import, or `require`). `es-toolkit`'s `isEqual` returns
 *    `false` for Prisma `[object Decimal]` instances and treats `Buffer` and `Uint8Array` as
 *    unequal; use `@template/shared/utils/isEqualValue` instead.
 */
import ts from 'typescript';
import {
  applyExemptionsAndBaselineThenExit,
  fetchSource,
  lineAt,
  listFiles,
  type Violation,
} from './ciRuleRunner';
import { memberAccessName, parseTsxSource, propertyNameText, unwrapExpression } from './tsAst';

const CODE_EXTENSION = /\.(?:[cm]?[jt]sx?)$/;
const PACKAGE_JSON_PATTERN = /(^|\/)package\.json$/;
const PACKAGE_DEPENDENCY_SECTIONS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
] as const;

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

const stringLiteralText = (node: ts.Node | undefined): string | null => {
  if (!node) return null;
  const candidate = ts.isExpression(node) ? unwrapExpression(node) : node;
  return ts.isStringLiteralLike(candidate) ? candidate.text : null;
};

const boundPropertyName = (element: ts.BindingElement): string | null => {
  if (element.propertyName) return propertyNameText(element.propertyName);
  return ts.isIdentifier(element.name) ? element.name.text : null;
};

const isMockModuleCallee = (expression: ts.Expression): boolean => {
  const access = memberAccessName(unwrapExpression(expression));
  if (!access || access.name !== 'module') return false;
  const target = unwrapExpression(access.object);
  return ts.isIdentifier(target) && target.text === 'mock';
};

const unwrapRuntimeExpressionUp = (node: ts.Node): ts.Node => {
  let current: ts.Node = node;
  while (
    current.parent &&
    (ts.isParenthesizedExpression(current.parent) ||
      ts.isAwaitExpression(current.parent) ||
      ts.isAsExpression(current.parent) ||
      ts.isSatisfiesExpression(current.parent) ||
      ts.isTypeAssertionExpression(current.parent) ||
      ts.isNonNullExpression(current.parent))
  ) {
    current = current.parent;
  }
  return current;
};

const recordViolationIfForbiddenSpecifier = (
  relativePath: string,
  source: string,
  sourceFile: ts.SourceFile,
  specifier: string | null,
  node: ts.Node,
): boolean => {
  if (!specifier || !isForbiddenPackageSpecifier(specifier)) return false;
  violations.push({
    file: relativePath,
    line: lineAt(source, node.getStart(sourceFile)),
    key: `specifier:${specifier}`,
    detail: `forbidden import "${specifier}"; use es-toolkit core instead`,
  });
  return true;
};

const recordDirectIsEqualViolation = (
  relativePath: string,
  source: string,
  sourceFile: ts.SourceFile,
  node: ts.Node,
  detail: string,
): void => {
  violations.push({
    file: relativePath,
    line: lineAt(source, node.getStart(sourceFile)),
    key: 'es-toolkit:isEqual',
    detail,
  });
};

const scanPackageJson = (relativePath: string): void => {
  const source = fetchSource(relativePath);
  if (!/lodash|es-toolkit\/compat/.test(source)) return;
  const manifest = JSON.parse(source) as Record<string, unknown>;
  for (const section of PACKAGE_DEPENDENCY_SECTIONS) {
    const entries = manifest[section];
    if (!entries || typeof entries !== 'object') continue;
    for (const [packageName, rawVersion] of Object.entries(entries as Record<string, unknown>)) {
      if (isForbiddenPackageSpecifier(packageName)) {
        violations.push({
          file: relativePath,
          line: lineOfJsonKey(source, packageName),
          key: `${section}:${packageName}`,
          detail: `forbidden dependency "${packageName}" in ${section}; use es-toolkit core`,
        });
      }
      if (typeof rawVersion === 'string') {
        const aliasedPackage = parseNpmAliasPackageName(rawVersion);
        if (aliasedPackage && isForbiddenPackageSpecifier(aliasedPackage)) {
          violations.push({
            file: relativePath,
            line: lineOfJsonKey(source, packageName),
            key: `${section}:${packageName}:${aliasedPackage}`,
            detail: `forbidden npm alias "${packageName}" -> "${rawVersion}" in ${section}; use es-toolkit core`,
          });
        }
      }
    }
  }
};

const scanCodeFile = (relativePath: string): void => {
  const source = fetchSource(relativePath);
  if (!/lodash|es-toolkit/.test(source)) return;
  const sourceFile = parseTsxSource(relativePath, source);
  const esToolkitNamespaces = new Set<string>();

  const inspectDynamicEsToolkitResult = (call: ts.CallExpression): void => {
    const outer = unwrapRuntimeExpressionUp(call);
    const parent = outer.parent;
    if (!parent) return;
    if (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) {
      const access = memberAccessName(parent);
      if (access && access.name === 'isEqual') {
        recordDirectIsEqualViolation(
          relativePath,
          source,
          sourceFile,
          parent,
          'direct es-toolkit `isEqual` fails on Prisma Decimal and Buffer/Uint8Array; use `@template/shared/utils/isEqualValue`',
        );
      }
      return;
    }
    if (ts.isVariableDeclaration(parent) && parent.initializer === outer) {
      if (ts.isIdentifier(parent.name)) {
        esToolkitNamespaces.add(parent.name.text);
        return;
      }
      if (ts.isObjectBindingPattern(parent.name)) {
        for (const element of parent.name.elements) {
          if (boundPropertyName(element) === 'isEqual') {
            recordDirectIsEqualViolation(
              relativePath,
              source,
              sourceFile,
              element,
              'direct es-toolkit `isEqual` fails on Prisma Decimal and Buffer/Uint8Array; use `@template/shared/utils/isEqualValue`',
            );
          }
        }
      }
    }
  };

  const visitImportsAndCalls = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const specifier = stringLiteralText(node.moduleSpecifier);
      recordViolationIfForbiddenSpecifier(
        relativePath,
        source,
        sourceFile,
        specifier,
        node.moduleSpecifier,
      );
      if (specifier && isEsToolkitCoreSpecifier(specifier) && node.importClause?.namedBindings) {
        const { namedBindings } = node.importClause;
        if (ts.isNamedImports(namedBindings)) {
          for (const element of namedBindings.elements) {
            const importedName = element.propertyName?.text ?? element.name.text;
            if (importedName === 'isEqual') {
              recordDirectIsEqualViolation(
                relativePath,
                source,
                sourceFile,
                element,
                'direct es-toolkit `isEqual` fails on Prisma Decimal and Buffer/Uint8Array; use `@template/shared/utils/isEqualValue`',
              );
            }
          }
        } else if (ts.isNamespaceImport(namedBindings)) {
          esToolkitNamespaces.add(namedBindings.name.text);
        }
      }
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const specifier = stringLiteralText(node.moduleSpecifier);
      recordViolationIfForbiddenSpecifier(
        relativePath,
        source,
        sourceFile,
        specifier,
        node.moduleSpecifier,
      );
      if (
        specifier &&
        isEsToolkitCoreSpecifier(specifier) &&
        node.exportClause &&
        ts.isNamedExports(node.exportClause)
      ) {
        for (const element of node.exportClause.elements) {
          const exportedName = element.propertyName?.text ?? element.name.text;
          if (exportedName === 'isEqual') {
            recordDirectIsEqualViolation(
              relativePath,
              source,
              sourceFile,
              element,
              'direct es-toolkit `isEqual` re-export fails on Prisma Decimal and Buffer/Uint8Array; use `@template/shared/utils/isEqualValue`',
            );
          }
        }
      }
    } else if (ts.isExternalModuleReference(node)) {
      const specifier = stringLiteralText(node.expression);
      recordViolationIfForbiddenSpecifier(
        relativePath,
        source,
        sourceFile,
        specifier,
        node.expression,
      );
      if (
        specifier &&
        isEsToolkitCoreSpecifier(specifier) &&
        ts.isImportEqualsDeclaration(node.parent)
      ) {
        esToolkitNamespaces.add(node.parent.name.text);
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const specifier = stringLiteralText(node.argument.literal);
      recordViolationIfForbiddenSpecifier(
        relativePath,
        source,
        sourceFile,
        specifier,
        node.argument,
      );
      if (specifier && isEsToolkitCoreSpecifier(specifier) && node.qualifier) {
        const qualifierText = node.qualifier.getText(sourceFile);
        if (qualifierText === 'isEqual' || qualifierText.startsWith('isEqual.')) {
          recordDirectIsEqualViolation(
            relativePath,
            source,
            sourceFile,
            node.qualifier,
            'direct es-toolkit `isEqual` type reference; use `@template/shared/utils/isEqualValue`',
          );
        }
      }
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require';
      const isMockModule = isMockModuleCallee(node.expression);
      if (isDynamicImport || isRequire || isMockModule) {
        const specifier = stringLiteralText(node.arguments[0]);
        recordViolationIfForbiddenSpecifier(
          relativePath,
          source,
          sourceFile,
          specifier,
          node.arguments[0],
        );
        if ((isDynamicImport || isRequire) && specifier && isEsToolkitCoreSpecifier(specifier)) {
          inspectDynamicEsToolkitResult(node);
        }
      }
    }
    ts.forEachChild(node, visitImportsAndCalls);
  };

  visitImportsAndCalls(sourceFile);

  if (esToolkitNamespaces.size === 0) return;

  const visitNamespaceUsages = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const access = memberAccessName(node);
      if (access && access.name === 'isEqual') {
        const receiver = unwrapExpression(access.object);
        if (ts.isIdentifier(receiver) && esToolkitNamespaces.has(receiver.text)) {
          recordDirectIsEqualViolation(
            relativePath,
            source,
            sourceFile,
            node,
            'direct es-toolkit `isEqual` via namespace fails on Prisma Decimal and Buffer/Uint8Array; use `@template/shared/utils/isEqualValue`',
          );
          return;
        }
      }
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer
    ) {
      const initializer = unwrapExpression(node.initializer);
      if (ts.isIdentifier(initializer) && esToolkitNamespaces.has(initializer.text)) {
        for (const element of node.name.elements) {
          if (boundPropertyName(element) === 'isEqual') {
            recordDirectIsEqualViolation(
              relativePath,
              source,
              sourceFile,
              element,
              'direct es-toolkit `isEqual` via namespace destructuring fails on Prisma Decimal and Buffer/Uint8Array; use `@template/shared/utils/isEqualValue`',
            );
          }
        }
      }
    }
    ts.forEachChild(node, visitNamespaceUsages);
  };

  visitNamespaceUsages(sourceFile);
};

const trackedFiles = (extension: RegExp): string[] =>
  listFiles(['.'], extension)
    .map((file) => file.replace(/^\.\//, ''))
    .filter((file) => !file.startsWith('scripts/ci/rule-violations/'));

for (const relativePath of trackedFiles(PACKAGE_JSON_PATTERN)) {
  scanPackageJson(relativePath);
}

for (const relativePath of trackedFiles(CODE_EXTENSION)) {
  scanCodeFile(relativePath);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-lodash-es-toolkit-compat-or-direct-is-equal',
  violations,
  failureExplanationLines: [
    'Forbidden lodash, es-toolkit/compat, or direct es-toolkit isEqual usage found:',
    '  Use es-toolkit core and `@template/shared/utils/isEqualValue` instead (docs/claude/STYLE.md).',
  ],
  passMessage: 'No lodash, es-toolkit/compat, or direct es-toolkit isEqual usage found.',
});
