#!/usr/bin/env bun
/**
 * Detector for the no-default-order-by-created-at CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noDefaultOrderByCreatedAt.ts [--write-baseline]
 *
 * Every Prisma model primary key is a time-ordered UUIDv7 (`uuidv7-ids`), and `paginate()` /
 * `cursorPaginate()` default to `{ id: 'desc' }` via `buildOrderBy` / `buildCursorOrderBy`.
 * Passing `createdAt` in `defaultOrderBy` (or in `orderBy` inside a `paginate`/`cursorPaginate`
 * call) is redundant and bypasses the primary-key index. Omit `defaultOrderBy` to sort newest
 * first by UUIDv7 `id`.
 */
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
import {
  callNameOf,
  enclosingDeclarationName,
  parseTsxSource,
  propertyNameText,
  unwrapExpression,
} from './tsAst';

const PAGINATE_CALLS = new Set(['paginate', 'cursorPaginate']);

const exemptions = fetchExemptions('no-default-order-by-created-at');
const usedExemptions = new Set<string>();
const violations: Violation[] = [];

const isCreatedAtStringLiteral = (expression: ts.Expression): boolean => {
  const unwrapped = unwrapExpression(expression);
  return ts.isStringLiteralLike(unwrapped) && unwrapped.text === 'createdAt';
};

const objectReferencesCreatedAt = (node: ts.ObjectLiteralExpression): boolean => {
  for (const prop of node.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = propertyNameText(prop.name);
    if (key === 'createdAt') return true;
    if (key === 'field' && isCreatedAtStringLiteral(prop.initializer)) return true;
  }
  return false;
};

const expressionReferencesCreatedAt = (expression: ts.Expression): boolean => {
  const unwrapped = unwrapExpression(expression);
  if (ts.isObjectLiteralExpression(unwrapped)) {
    return objectReferencesCreatedAt(unwrapped);
  }
  if (ts.isArrayLiteralExpression(unwrapped)) {
    return unwrapped.elements.some((element) => expressionReferencesCreatedAt(element));
  }
  return false;
};

const isDirectPaginateOption = (property: ts.PropertyAssignment): boolean => {
  const obj = property.parent;
  if (!ts.isObjectLiteralExpression(obj)) return false;
  const call = obj.parent;
  if (!call || !ts.isCallExpression(call)) return false;
  const calleeName = callNameOf(call);
  return calleeName !== null && PAGINATE_CALLS.has(calleeName);
};

for (const file of listFiles(['apps', 'packages'], /\.tsx?$/)) {
  if (isTestFile(file) || file.endsWith('.d.ts')) continue;
  const source = fetchSource(file);
  if (!source.includes('createdAt') || !/(defaultOrderBy|orderBy)/.test(source)) continue;
  const sourceFile = parseTsxSource(file, source);

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAssignment(node)) {
      const key = propertyNameText(node.name);
      const isFlaggedSlot =
        key === 'defaultOrderBy' || (key === 'orderBy' && isDirectPaginateOption(node));
      if (isFlaggedSlot && expressionReferencesCreatedAt(node.initializer)) {
        const owner = enclosingDeclarationName(node, sourceFile);
        const violationKey = `${owner}:${key}`;
        const exemptionKey = `${file}:${violationKey}`;
        if (exemptions.has(exemptionKey)) {
          usedExemptions.add(exemptionKey);
        } else {
          violations.push({
            file,
            line: lineAt(source, node.getStart(sourceFile)),
            key: violationKey,
            detail: `${owner} sets \`${key}\` to \`createdAt\`; omit it to use the default UUIDv7 \`id: 'desc'\` order`,
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-default-order-by-created-at',
  violations,
  usedExemptions,
  failureExplanationLines: [
    'Found `defaultOrderBy` (or `paginate`/`cursorPaginate` `orderBy`) sorting by `createdAt`.',
    'Every model uses time-ordered UUIDv7 primary keys, and pagination defaults to `{ id: "desc" }`.',
    'Remove `defaultOrderBy` on `createdAt` so queries use the primary-key index.',
  ],
  passMessage: 'No defaultOrderBy or paginated orderBy uses createdAt.',
});
