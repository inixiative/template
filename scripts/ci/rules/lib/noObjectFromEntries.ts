#!/usr/bin/env bun
/**
 * Detector for the no-object-from-entries CI rule. Run from the repo (or fixture) root:
 *   bun scripts/ci/rules/lib/noObjectFromEntries.ts [--write-baseline]
 *
 * Hand-rolled `Object.fromEntries(...)` calls replace readable `es-toolkit` transforms (`keyBy`,
 * `mapValues`, `zipObject`, `pick`, `pickBy`, `omit`, `omitBy`) with nested tuple-array churn
 * (docs/claude/STYLE.md § Object & Collection Transforms). Fails on any reference to
 * `Object.fromEntries` (calls, aliases, callbacks, destructuring, `globalThis.Object.fromEntries`)
 * in non-test source under `apps/` and `packages/`.
 *
 * Legitimate conversions of Web-API iterables (`URLSearchParams`, `Headers`) where `es-toolkit` has
 * no equivalent go in `scripts/ci/no-object-from-entries/exempt.txt` as `<file>:<key>\t<reason>`.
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

const exemptions = fetchExemptions('no-object-from-entries');
const usedExemptions = new Set<string>();
const violations: Violation[] = [];

const isGlobalObjectReference = (expression: ts.Expression): boolean => {
  const unwrapped = unwrapExpression(expression);
  if (ts.isIdentifier(unwrapped)) return unwrapped.text === 'Object';
  const access = memberAccessName(unwrapped);
  return (
    access !== null &&
    access.name === 'Object' &&
    ts.isIdentifier(unwrapExpression(access.object)) &&
    (unwrapExpression(access.object) as ts.Identifier).text === 'globalThis'
  );
};

const boundNameOf = (element: ts.BindingElement): string | null => {
  if (element.propertyName) return propertyNameText(element.propertyName);
  if (ts.isIdentifier(element.name)) return element.name.text;
  return null;
};

const recordViolation = (
  file: string,
  source: string,
  sourceFile: ts.SourceFile,
  node: ts.Node,
): void => {
  const owner = enclosingDeclarationName(node, sourceFile);
  const key = `${owner}: Object.fromEntries`;
  const exemptionKey = `${file}:${key}`;
  if (exemptions.has(exemptionKey)) {
    usedExemptions.add(exemptionKey);
    return;
  }
  violations.push({
    file,
    line: lineAt(source, node.getStart(sourceFile)),
    key,
    detail: `${owner} uses \`Object.fromEntries\`; use es-toolkit (keyBy, mapValues, zipObject, pick/omit)`,
  });
};

for (const file of listFiles(['apps', 'packages'], /\.tsx?$/)) {
  if (isTestFile(file) || file.endsWith('.d.ts')) continue;
  const source = fetchSource(file);
  if (!/fromEntries/.test(source)) continue;
  const sourceFile = parseTsxSource(file, source);

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const access = memberAccessName(node);
      if (access && access.name === 'fromEntries' && isGlobalObjectReference(access.object)) {
        recordViolation(file, source, sourceFile, node);
        return;
      }
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isObjectBindingPattern(node.name) &&
      node.initializer &&
      isGlobalObjectReference(node.initializer)
    ) {
      for (const element of node.name.elements) {
        if (boundNameOf(element) === 'fromEntries') {
          recordViolation(file, source, sourceFile, element);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

applyExemptionsAndBaselineThenExit({
  rule: 'no-object-from-entries',
  violations,
  usedExemptions,
  failureExplanationLines: [
    'Hand-rolled Object.fromEntries usage found. Use es-toolkit instead (docs/claude/STYLE.md):',
    '  keyBy / mapValues / zipObject / pick / pickBy / omit / omitBy',
    'For genuine Web-API iterables (URLSearchParams, Headers), add `<file>:<key>\\t<reason>` to scripts/ci/no-object-from-entries/exempt.txt.',
  ],
  passMessage: 'No hand-rolled Object.fromEntries calls found.',
});
