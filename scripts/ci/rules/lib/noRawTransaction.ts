import ts from 'typescript';
import {
  applyExemptionsAndBaselineThenExit,
  fetchExemptions,
  fetchSource,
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

const rule = 'no-raw-transaction';
const exemptions = fetchExemptions(rule);
const usedExemptions = new Set<string>();
const violations: Violation[] = [];

for (const file of listFiles(['apps', 'packages'], /\.tsx?$/)) {
  if (file === 'packages/db/src/client.ts') continue;
  const source = fetchSource(file);
  if (!/\braw\b|\$(transaction|queryRaw|executeRaw)/.test(source)) continue;

  const parsed = parseTsxSource(file, source);
  const clients = new Set(['db']);
  const isClient = (expression: ts.Expression) => {
    const value = unwrapExpression(expression);
    if (ts.isIdentifier(value)) return clients.has(value.text);
    if (memberAccessName(value)?.name === 'db') return true;
    if (!ts.isCallExpression(value) || memberAccessName(value.expression)?.name !== 'get')
      return false;
    const [key] = value.arguments;
    return key && ts.isStringLiteralLike(key) && key.text === 'db';
  };

  const check = (node: ts.Node, object: ts.Expression, name: string | null) => {
    if (!name) return;
    if (name === '$queryRaw' && file === 'apps/api/src/lib/prisma/orderedList.ts') return;
    if (name === 'raw' && !isClient(object)) return;
    if (
      name !== 'raw' &&
      !/^\$(transaction|queryRaw(Typed|Unsafe)?|executeRaw(Unsafe)?)$/.test(name)
    )
      return;

    const scope = enclosingDeclarationName(node, parsed);
    const query = ts.isTaggedTemplateExpression(node.parent)
      ? node.parent.template.getText(parsed).slice(1, -1).trim().replace(/\s+/g, ' ')
      : undefined;
    const key = [scope, name, query].filter(Boolean).join(':');
    const exemption = `${file}:${key}`;
    if (exemptions.has(exemption)) {
      usedExemptions.add(exemption);
      return;
    }
    violations.push({
      file,
      line: lineAt(source, node.getStart(parsed)),
      key,
      detail: `${key} — use the scoped db client and db.txn() so writes run hooks, audit and test tracking.`,
    });
  };

  const visit = (node: ts.Node): void => {
    if (ts.isImportSpecifier(node) && node.propertyName?.text === 'db') clients.add(node.name.text);
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const { name, initializer } = node;
      if (ts.isIdentifier(name) && isClient(initializer)) clients.add(name.text);
      if (ts.isObjectBindingPattern(name)) {
        for (const element of name.elements) {
          if (!ts.isIdentifier(element.name)) continue;
          const key = propertyNameText(element.propertyName ?? element.name);
          if (key === 'db') clients.add(element.name.text);
          check(element, initializer, key);
        }
      }
    }
    if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) {
      const member = memberAccessName(node);
      if (member) check(node, member.object, member.name);
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
}

applyExemptionsAndBaselineThenExit({
  rule,
  usedExemptions,
  violations,
  failureExplanationLines: ['Keep application code and tests on the scoped database client.'],
  passMessage: 'No unapproved raw database access.',
});
