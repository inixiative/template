#!/usr/bin/env bun
/**
 * Detector for the no-api-query-or-mutation-lambdas CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noApiQueryOrMutationLambdas.ts [--write-baseline]
 *
 * Enforces passing generated `sdk` leaves directly to `apiQuery`, `apiQueryOptions`,
 * `apiBatchQuery`, and `apiMutation` in non-test files under `packages/ui/src` and `apps/`.
 * Refuses inline or locally-constructed `{ fn: ... }` object-literal wrappers (as well as
 * raw function expressions).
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
import { callNameOf, enclosingDeclarationName, parseTsxSource, unwrapExpression } from './tsAst';

const GUARDED_HELPERS = new Set(['apiQuery', 'apiMutation', 'apiQueryOptions', 'apiBatchQuery']);

const collectObjectLiteralBindings = (sourceFile: ts.SourceFile): Set<string> => {
  const names = new Set<string>();
  const visit = (node: ts.Node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isObjectLiteralExpression(unwrapExpression(node.initializer))
    ) {
      names.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return names;
};

const violations: Violation[] = [];

for (const file of listFiles(['packages/ui/src', 'apps'], /\.tsx?$/)) {
  if (isTestFile(file)) continue;
  const source = fetchSource(file);
  const sourceFile = parseTsxSource(file, source);
  const objectLiteralBindings = collectObjectLiteralBindings(sourceFile);

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const calleeName = callNameOf(node);
      if (calleeName && GUARDED_HELPERS.has(calleeName) && node.arguments.length > 0) {
        const firstArg = unwrapExpression(node.arguments[0]);
        const isAdHocWrapper =
          ts.isObjectLiteralExpression(firstArg) ||
          ts.isArrowFunction(firstArg) ||
          ts.isFunctionExpression(firstArg) ||
          (ts.isIdentifier(firstArg) && objectLiteralBindings.has(firstArg.text));
        if (isAdHocWrapper) {
          const scope = enclosingDeclarationName(node, sourceFile);
          violations.push({
            file,
            line: lineAt(source, node.getStart(sourceFile)),
            key: `${calleeName} in ${scope}`,
            detail: `hand-built wrapper passed to ${calleeName}(...); pass a generated sdk leaf directly (e.g. sdk.<module>.<op>)`,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-api-query-or-mutation-lambdas',
  violations,
  failureExplanationLines: [
    'Hand-built wrapper passed to apiQuery, apiMutation, apiQueryOptions, or apiBatchQuery. Pass a generated sdk leaf directly:',
    '  apiQuery(sdk.me.read)                                  // queryFn with generated queryKey',
    '  apiQueryOptions(sdk.project.read, { path })            // paired queryKey + queryFn',
    '  apiBatchQuery(sdk.me.integration.readMany, { query })  // batched queryKey + queryFn',
    '  apiMutation(sdk.token.delete)                          // direct mutationFn',
    '  apiMutation(sdk.organization.token.create, { path })   // mutationFn with bound options',
  ],
  passMessage:
    'All apiQuery, apiMutation, apiQueryOptions, and apiBatchQuery calls pass generated sdk leaves directly.',
});
