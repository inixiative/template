#!/usr/bin/env bun
/**
 * Detector for the no-manual-permission-middleware CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noManualPermissionMiddleware.ts [--write-baseline]
 *
 * Routes declare their authorization on the route template (`permission`, `submodelPermission`,
 * `authenticated`, `public`, `selfAuthorized`, `admin`, or `internal`), and
 * `routeAuthorizationMiddleware` installs `validatePermission` / `validateSubmodelPermission` /
 * `validateAuthenticatedMiddleware`. No other production code under `apps/api/src` may import,
 * re-export, dynamically load, or call them directly.
 */
import ts from 'typescript';
import {
  applyExemptionsAndBaselineThenExit,
  fetchSource,
  isTestFile,
  lineAt,
  listFiles,
  type Violation,
} from './ciRuleRunner';
import { callNameOf, parseTsxSource, unwrapExpression } from './tsAst';

const ALLOWED_FILES = new Set([
  'apps/api/src/lib/routeTemplates/utils/routeAuthorizationMiddleware.ts',
  'apps/api/src/middleware/validations/validatePermission.ts',
  'apps/api/src/middleware/validations/validateSubmodelPermission.ts',
]);

const FORBIDDEN_IDENTIFIERS = new Set([
  'validateAuthenticatedMiddleware',
  'validatePermission',
  'validateSubmodelPermission',
]);

const anyForbiddenName = [...FORBIDDEN_IDENTIFIERS].join('|');
const forbiddenNamePattern = new RegExp(anyForbiddenName);
const forbiddenModulePattern = new RegExp(`(?:^|/)(?:${anyForbiddenName})(?:\\.[cm]?[jt]sx?)?$`);

const isForbiddenModuleSpecifier = (specifier: string): boolean =>
  forbiddenModulePattern.test(specifier);

const firstStringArgument = (call: ts.CallExpression): string | null => {
  const arg = call.arguments[0];
  if (!arg) return null;
  const inner = unwrapExpression(arg);
  return ts.isStringLiteralLike(inner) ? inner.text : null;
};

const violations: Violation[] = [];

for (const file of listFiles(['apps/api/src'], /\.tsx?$/)) {
  if (isTestFile(file) || ALLOWED_FILES.has(file)) continue;
  const source = fetchSource(file);
  if (!forbiddenNamePattern.test(source)) continue;
  const sourceFile = parseTsxSource(file, source);

  const visit = (node: ts.Node) => {
    if (
      ts.isImportDeclaration(node) &&
      !node.importClause?.isTypeOnly &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      isForbiddenModuleSpecifier(node.moduleSpecifier.text)
    ) {
      const specifier = node.moduleSpecifier.text;
      violations.push({
        file,
        line: lineAt(source, node.getStart(sourceFile)),
        key: `import: ${specifier}`,
        detail: `manual import of ${specifier}; declare permission, submodelPermission, or authenticated on the route template instead`,
      });
    }

    if (
      ts.isExportDeclaration(node) &&
      !node.isTypeOnly &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      isForbiddenModuleSpecifier(node.moduleSpecifier.text)
    ) {
      const specifier = node.moduleSpecifier.text;
      violations.push({
        file,
        line: lineAt(source, node.getStart(sourceFile)),
        key: `re-export: ${specifier}`,
        detail: `manual re-export of ${specifier}; only routeAuthorizationMiddleware may wire it`,
      });
    }

    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const specifier = firstStringArgument(node);
        if (specifier && isForbiddenModuleSpecifier(specifier)) {
          violations.push({
            file,
            line: lineAt(source, node.getStart(sourceFile)),
            key: `dynamic-import: ${specifier}`,
            detail: `dynamic import of ${specifier}; declare permission, submodelPermission, or authenticated on the route template instead`,
          });
        }
      } else {
        const calleeName = callNameOf(node);
        if (calleeName === 'require') {
          const specifier = firstStringArgument(node);
          if (specifier && isForbiddenModuleSpecifier(specifier)) {
            violations.push({
              file,
              line: lineAt(source, node.getStart(sourceFile)),
              key: `require: ${specifier}`,
              detail: `require(${specifier}); declare permission, submodelPermission, or authenticated on the route template instead`,
            });
          }
        } else if (calleeName && FORBIDDEN_IDENTIFIERS.has(calleeName)) {
          violations.push({
            file,
            line: lineAt(source, node.getStart(sourceFile)),
            key: `call: ${calleeName}`,
            detail: `manual call to ${calleeName}(); declare permission, submodelPermission, or authenticated on the route template instead`,
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-manual-permission-middleware',
  violations,
  failureExplanationLines: [
    'Routes must declare `permission`, `submodelPermission`, or `authenticated` on the route template rather than',
    'installing `validatePermission`, `validateSubmodelPermission`, or `validateAuthenticatedMiddleware` manually in route middleware or router `.use(...)`.',
    'Only `apps/api/src/lib/routeTemplates/utils/routeAuthorizationMiddleware.ts` may wire them.',
  ],
  passMessage:
    'No manual validatePermission / validateSubmodelPermission / validateAuthenticatedMiddleware usage outside routeAuthorizationMiddleware.',
});
