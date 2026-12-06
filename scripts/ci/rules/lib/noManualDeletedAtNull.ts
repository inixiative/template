#!/usr/bin/env bun
/**
 * Detector for the no-manual-deleted-at-null CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noManualDeletedAtNull.ts [--write-baseline]
 *
 * The Prisma client composes `softDeleteScopeExtension()` (`packages/db/src/extensions/softDeleteScopeExtension.ts`),
 * which automatically injects `deletedAt: null` on scoped read and write `where` clauses (including
 * nested relation filters and includes). Inside a `db.withDeleted(...)` block, restore the default
 * scope with `db.withoutDeleted(...)` instead of hand-writing `deletedAt: null` in `where` clauses.
 *
 * Write payloads (`data`, `create`, `update`, `set`) and negated tombstone checks (`NOT: { deletedAt: null }`)
 * are legitimate and are never flagged. Genuine scope/cascade internals that deliberately opt out go in
 * `scripts/ci/no-manual-deleted-at-null/exempt.txt` as `<file>:<key>\t<reason>`.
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
  enclosingDeclarationName,
  memberAccessName,
  parseTsxSource,
  propertyNameText,
  unwrapExpression,
} from './tsAst';

const WRITE_PAYLOAD_KEYS = new Set(['data', 'create', 'update', 'set']);
const WHERE_HELPER_CALLS = new Set(['andWhere', 'orWhere']);
const WHERE_IDENTIFIER_PATTERN = /^(where|.*Where)$/;

const exemptions = fetchExemptions('no-manual-deleted-at-null');
const usedExemptions = new Set<string>();
const violations: Violation[] = [];

const isNullFilterExpression = (expression: ts.Expression): boolean => {
  const unwrapped = unwrapExpression(expression);
  if (unwrapped.kind === ts.SyntaxKind.NullKeyword) return true;
  if (ts.isObjectLiteralExpression(unwrapped) && unwrapped.properties.length === 1) {
    const [onlyProperty] = unwrapped.properties;
    if (
      onlyProperty &&
      ts.isPropertyAssignment(onlyProperty) &&
      propertyNameText(onlyProperty.name) === 'equals' &&
      unwrapExpression(onlyProperty.initializer).kind === ts.SyntaxKind.NullKeyword
    ) {
      return true;
    }
  }
  return false;
};

const callNameOf = (call: ts.CallExpression): string | null => {
  const callee = unwrapExpression(call.expression);
  if (ts.isIdentifier(callee)) return callee.text;
  const access = memberAccessName(callee);
  return access ? access.name : null;
};

const isFindForUpdateWhereArgument = (node: ts.Node, parent: ts.Node): boolean =>
  ts.isCallExpression(parent) &&
  parent.arguments[1] === node &&
  callNameOf(parent) === 'findForUpdate';

const isInsideWhereFilter = (property: ts.PropertyAssignment): boolean => {
  let child: ts.Node = property;
  let current: ts.Node | undefined = property.parent;
  while (current) {
    if (ts.isPropertyAssignment(current)) {
      const key = propertyNameText(current.name);
      if (key === 'NOT' || (key !== null && WRITE_PAYLOAD_KEYS.has(key))) return false;
      if (key === 'where') return true;
    }
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name)) {
      return WHERE_IDENTIFIER_PATTERN.test(current.name.text);
    }
    if (ts.isFunctionDeclaration(current) && current.name) {
      return WHERE_IDENTIFIER_PATTERN.test(current.name.text);
    }
    if (ts.isMethodDeclaration(current)) {
      const methodName = propertyNameText(current.name);
      return methodName !== null && WHERE_IDENTIFIER_PATTERN.test(methodName);
    }
    if (ts.isArrowFunction(current) || ts.isFunctionExpression(current)) {
      const parent = current.parent;
      if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
        return WHERE_IDENTIFIER_PATTERN.test(parent.name.text);
      }
      if (parent && ts.isPropertyAssignment(parent)) {
        const key = propertyNameText(parent.name);
        if (key && WHERE_IDENTIFIER_PATTERN.test(key)) return true;
      }
      // Inline callbacks inside a call (e.g. `where: { OR: ids.map((id) => ({ id, deletedAt: null })) }`)
      // inherit the enclosing filter context; standalone functions stop the walk.
      if (!parent || !ts.isCallExpression(parent)) return false;
    }
    if (isFindForUpdateWhereArgument(child, current)) return true;
    if (ts.isCallExpression(current)) {
      const calleeName = callNameOf(current);
      if (calleeName && WHERE_HELPER_CALLS.has(calleeName)) return true;
    }
    child = current;
    current = current.parent;
  }
  return false;
};

// Derives a stable, format-independent context label (e.g. `token.updateManyAndReturn`,
// `spaceUsers`, `findForUpdate`) so keys neither break on Biome rewraps nor collide across queries.
const queryTargetLabel = (property: ts.PropertyAssignment, sourceFile: ts.SourceFile): string => {
  const relationPath: string[] = [];
  let current: ts.Node | undefined = property.parent;
  while (current) {
    if (ts.isCallExpression(current)) {
      const callee = unwrapExpression(current.expression);
      const outer = memberAccessName(callee);
      if (outer) {
        const inner = memberAccessName(outer.object);
        const callLabel = inner ? `${inner.name}.${outer.name}` : outer.name;
        return relationPath.length ? `${callLabel}:${relationPath.reverse().join('.')}` : callLabel;
      }
      if (ts.isIdentifier(callee)) {
        return relationPath.length
          ? `${callee.text}:${relationPath.reverse().join('.')}`
          : callee.text;
      }
    }
    if (ts.isPropertyAssignment(current)) {
      const key = propertyNameText(current.name);
      if (key && key !== 'where' && key !== 'some' && key !== 'every' && key !== 'is') {
        relationPath.push(key);
      }
    }
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name)) {
      return current.name.text;
    }
    if (ts.isFunctionDeclaration(current) && current.name) {
      return current.name.text;
    }
    current = current.parent;
  }
  return property.getText(sourceFile).replace(/\s+/g, ' ').trim();
};

for (const file of listFiles(['apps', 'packages'], /\.tsx?$/)) {
  if (isTestFile(file) || file.endsWith('.d.ts')) continue;
  const source = fetchSource(file);
  if (!/deletedAt/.test(source)) continue;
  const sourceFile = parseTsxSource(file, source);

  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      propertyNameText(node.name) === 'deletedAt' &&
      isNullFilterExpression(node.initializer) &&
      isInsideWhereFilter(node)
    ) {
      const owner = enclosingDeclarationName(node, sourceFile);
      const target = queryTargetLabel(node, sourceFile);
      const key = `${owner}:${target}`;
      const exemptionKey = `${file}:${key}`;
      if (exemptions.has(exemptionKey)) {
        usedExemptions.add(exemptionKey);
      } else {
        violations.push({
          file,
          line: lineAt(source, node.getStart(sourceFile)),
          key,
          detail: `${owner} (${target}) hand-writes \`deletedAt: null\` in a query where clause; rely on softDeleteScopeExtension or wrap in db.withoutDeleted(...)`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-manual-deleted-at-null',
  violations,
  usedExemptions,
  failureExplanationLines: [
    'Manual `deletedAt: null` found inside query `where` clauses (docs/claude/DATABASE.md § Soft-delete read scoping).',
    'Rely on softDeleteScopeExtension, or wrap queries inside `db.withDeleted(...)` with `db.withoutDeleted(...)`.',
    'For scope/cascade internals where softDeleteScopeExtension deliberately opts out, add `<file>:<key>\\t<reason>` to scripts/ci/no-manual-deleted-at-null/exempt.txt.',
  ],
  passMessage: 'No manual deletedAt: null filters found in query where clauses.',
});
