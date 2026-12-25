#!/usr/bin/env bun
/**
 * Detector for the no-logic-in-barrels CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noLogicInBarrels.ts [--write-baseline]
 *
 * Barrel `index.ts(x)` files are public re-export surfaces, not places to define functions,
 * validators, classes, or control flow (docs/claude/NAMING.md, docs/claude/STYLE.md). Putting
 * business logic in a barrel hides helpers behind a directory import and turns barrels into
 * grab-bags.
 *
 * Out of scope: non-barrel entrypoints (app `src/index.ts`, TanStack Router `routes/.../index.tsx`
 * files, and inquiry service directories). Any other registration entrypoint goes in
 * `scripts/ci/no-logic-in-barrels/exempt.txt` as `<file>:<key>\t<reason>`.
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
import { hasDeclareModifier, parseTsxSource, unwrapExpression } from './tsAst';

const NON_BARREL_ENTRYPOINTS = [
  /^apps\/[^/]+\/src\/index\.tsx?$/,
  /^apps\/[^/]+\/app\/routes\/(.+\/)?index\.tsx?$/,
  /^apps\/api\/src\/modules\/inquiry\/services\/[^/]+\/index\.ts$/,
];

const exemptions = fetchExemptions('no-logic-in-barrels');
const usedExemptions = new Set<string>();
const violations: Violation[] = [];

const isCallableOrClassValue = (expression: ts.Expression): boolean => {
  const unwrapped = unwrapExpression(expression);
  return (
    ts.isArrowFunction(unwrapped) ||
    ts.isFunctionExpression(unwrapped) ||
    ts.isClassExpression(unwrapped)
  );
};

const isControlFlowStatement = (statement: ts.Statement): boolean =>
  ts.isIfStatement(statement) ||
  ts.isForStatement(statement) ||
  ts.isForInStatement(statement) ||
  ts.isForOfStatement(statement) ||
  ts.isWhileStatement(statement) ||
  ts.isDoStatement(statement) ||
  ts.isSwitchStatement(statement) ||
  ts.isTryStatement(statement) ||
  ts.isBlock(statement);

const recordViolation = (
  file: string,
  source: string,
  sourceFile: ts.SourceFile,
  node: ts.Node,
  key: string,
  detail: string,
): void => {
  const exemptionKey = `${file}:${key}`;
  if (exemptions.has(exemptionKey)) {
    usedExemptions.add(exemptionKey);
    return;
  }
  violations.push({
    file,
    line: lineAt(source, node.getStart(sourceFile)),
    key,
    detail,
  });
};

for (const file of listFiles(['apps', 'packages'], /(^|\/)index\.tsx?$/)) {
  if (isTestFile(file) || file.endsWith('.d.ts')) continue;
  if (NON_BARREL_ENTRYPOINTS.some((pattern) => pattern.test(file))) continue;

  const source = fetchSource(file);
  const sourceFile = parseTsxSource(file, source);

  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement)) {
      if (!statement.body || hasDeclareModifier(statement)) continue;
      const name = statement.name?.text ?? '<anonymous>';
      recordViolation(
        file,
        source,
        sourceFile,
        statement,
        `function ${name}`,
        `defines function \`${name}\` inside a barrel index file; move it to a named sibling file and re-export`,
      );
    } else if (ts.isClassDeclaration(statement)) {
      if (hasDeclareModifier(statement)) continue;
      const name = statement.name?.text ?? '<anonymous>';
      recordViolation(
        file,
        source,
        sourceFile,
        statement,
        `class ${name}`,
        `defines class \`${name}\` inside a barrel index file; move it to a named sibling file and re-export`,
      );
    } else if (ts.isExportAssignment(statement) && isCallableOrClassValue(statement.expression)) {
      recordViolation(
        file,
        source,
        sourceFile,
        statement,
        'export default',
        'exports a function or class directly from a barrel index file; move it to a named sibling file and re-export',
      );
    } else if (ts.isVariableStatement(statement)) {
      if (hasDeclareModifier(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (declaration.initializer && isCallableOrClassValue(declaration.initializer)) {
          const name = declaration.name.getText(sourceFile);
          recordViolation(
            file,
            source,
            sourceFile,
            declaration,
            `const ${name}`,
            `defines function or class \`${name}\` inside a barrel index file; move it to a named sibling file and re-export`,
          );
        }
      }
    } else if (isControlFlowStatement(statement)) {
      const kindName = ts.SyntaxKind[statement.kind];
      recordViolation(
        file,
        source,
        sourceFile,
        statement,
        kindName,
        `contains top-level ${kindName} inside a barrel index file; move logic to a named sibling file`,
      );
    }
  }
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-logic-in-barrels',
  violations,
  usedExemptions,
  failureExplanationLines: [
    'Executable logic found inside barrel index.ts(x) files (docs/claude/STYLE.md, docs/claude/NAMING.md).',
    'Move functions, validators, classes, and control flow into named sibling files and re-export from index.ts.',
    'For a true registration entrypoint, add `<file>:<key>\\t<reason>` to scripts/ci/no-logic-in-barrels/exempt.txt.',
  ],
  passMessage: 'No executable logic found in barrel index files.',
});
