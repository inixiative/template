#!/usr/bin/env bun
/**
 * Detector for the controllers-use-make-controller CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/controllersUseMakeController.ts [--write-baseline]
 *
 * Every non-test controller file under `apps/api/src/modules/<module>/controllers/<name>.ts`
 * must export `<name>Controller` constructed via `makeController(<name>Route, ...)` so
 * deferred create authorization, request refinements, auth probes, and response validation
 * are never silently bypassed by a raw handler.
 */
import { basename } from 'node:path';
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

const rule = 'controllers-use-make-controller';
const violations: Violation[] = [];

type ExportedControllerTarget = {
  node: ts.Node;
  expression: ts.Expression;
};

const exportedControllerTarget = (
  sourceFile: ts.SourceFile,
  expectedController: string,
): ExportedControllerTarget | null => {
  for (const statement of sourceFile.statements) {
    if (
      !ts.isVariableStatement(statement) ||
      !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      continue;
    }
    for (const declaration of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(declaration.name) &&
        declaration.name.text === expectedController &&
        declaration.initializer
      ) {
        return { node: declaration, expression: declaration.initializer };
      }
    }
  }
  return null;
};

const controllerViolationDetail = (
  expression: ts.Expression,
  expectedRoute: string,
): string | null => {
  const unwrapped = unwrapExpression(expression);
  if (!ts.isCallExpression(unwrapped) || callNameOf(unwrapped) !== 'makeController') {
    return `must be built with makeController(${expectedRoute}, handler)`;
  }
  const firstArgument = unwrapped.arguments[0] ? unwrapExpression(unwrapped.arguments[0]) : null;
  const routeName = firstArgument && ts.isIdentifier(firstArgument) ? firstArgument.text : null;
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

  const target = exportedControllerTarget(sourceFile, expectedController);
  if (!target) {
    violations.push({
      file,
      line: 1,
      key: file,
      detail: `must export ${expectedController} built with makeController(${expectedRoute}, handler)`,
    });
    continue;
  }

  const detail = controllerViolationDetail(target.expression, expectedRoute);
  if (detail) {
    violations.push({
      file,
      line: lineAt(source, target.node.getStart(sourceFile)),
      key: file,
      detail: `${expectedController} ${detail}`,
    });
  }
}

applyExemptionsAndBaselineThenExit({
  rule,
  violations,
  failureExplanationLines: [
    'Every controller under `apps/api/src/modules/**/controllers/<name>.ts` must export `<name>Controller`',
    'built with `makeController(<name>Route, handler)` so deferred create authorization,',
    'request refinements, auth probes, and response validation always run.',
  ],
  passMessage: 'Every module controller is built with makeController(matchingRoute, handler).',
});
