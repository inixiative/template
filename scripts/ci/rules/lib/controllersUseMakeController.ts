#!/usr/bin/env bun
/**
 * Detector for the controllers-use-make-controller CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/controllersUseMakeController.ts [--write-baseline]
 *
 * Every non-test controller file under `apps/api/src/modules/<module>/controllers/<name>.ts`
 * must export `<name>Controller` (or `export default`) constructed via
 * `makeController(<name>Route, ...)` so deferred create authorization, request refinements,
 * auth probes, and response validation are never silently bypassed by a raw handler.
 */
import { basename } from 'node:path';
import ts from 'typescript';
import {
  applyExemptionsAndBaselineThenExit,
  fetchExemptions,
  fetchSource,
  isTestFile,
  lineAt,
  listFiles,
  type Violation,
} from './ciRuleRunner';
import { callNameOf, parseTsxSource, unwrapExpression } from './tsAst';

const rule = 'controllers-use-make-controller';
const exemptions = fetchExemptions(rule);
const usedExemptions = new Set<string>();
const violations: Violation[] = [];

const controllerViolationDetail = (expr: ts.Expression, expectedRoute: string): string | null => {
  const unwrapped = unwrapExpression(expr);
  if (!ts.isCallExpression(unwrapped) || callNameOf(unwrapped) !== 'makeController') {
    return `must be built with makeController(${expectedRoute}, handler)`;
  }
  const firstArg = unwrapped.arguments[0] ? unwrapExpression(unwrapped.arguments[0]) : null;
  const routeName = firstArg && ts.isIdentifier(firstArg) ? firstArg.text : null;
  if (routeName !== expectedRoute) {
    return `passes ${routeName ?? 'non-identifier'} to makeController instead of ${expectedRoute}`;
  }
  return null;
};

for (const file of listFiles(['apps/api/src/modules'], /\.ts$/)) {
  if (isTestFile(file) || !/\/controllers\/[^/]+\.ts$/.test(file)) continue;
  const source = fetchSource(file);
  const sourceFile = parseTsxSource(file, source);
  const baseName = basename(file, '.ts');
  const expectedController = `${baseName}Controller`;
  const expectedRoute = `${baseName}Route`;

  let exportNode: ts.Node | null = null;
  let exportExpr: ts.Expression | null = null;

  for (const stmt of sourceFile.statements) {
    if (
      ts.isVariableStatement(stmt) &&
      stmt.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      for (const decl of stmt.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          decl.name.text === expectedController &&
          decl.initializer
        ) {
          exportNode = decl;
          exportExpr = decl.initializer;
        }
      }
    } else if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
      exportNode = stmt;
      exportExpr = stmt.expression;
    }
  }

  let violationDetail: string | null = null;
  let violationLine = 1;

  if (!exportNode || !exportExpr) {
    violationDetail = `must export ${expectedController} (or default) built with makeController(${expectedRoute}, handler)`;
  } else {
    const detail = controllerViolationDetail(exportExpr, expectedRoute);
    if (detail) {
      violationDetail = `${expectedController} ${detail}`;
      violationLine = lineAt(source, exportNode.getStart(sourceFile));
    }
  }

  if (violationDetail) {
    if (exemptions.has(file)) {
      usedExemptions.add(file);
    } else {
      violations.push({
        file,
        line: violationLine,
        key: file,
        detail: violationDetail,
      });
    }
  }
}

applyExemptionsAndBaselineThenExit({
  rule,
  violations,
  usedExemptions,
  failureExplanationLines: [
    'Every controller under `apps/api/src/modules/**/controllers/<name>.ts` must export `<name>Controller`',
    '(or default) built with `makeController(<name>Route, handler)` so deferred create authorization,',
    'request refinements, auth probes, and response validation always run.',
    'If a non-deferred raw handler is genuinely required, add `<file>\\t<reason>` to `scripts/ci/controllers-use-make-controller/exempt.txt`.',
  ],
  passMessage: 'Every module controller is built with makeController(matchingRoute, handler).',
});
