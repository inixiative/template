/**
 * Shared TypeScript AST utilities for CI fence-rule detectors under scripts/ci/rules/lib/.
 * Kept separate from ciRuleRunner.ts so non-AST rules do not pay TypeScript import cost.
 */
import ts from 'typescript';

export const parseTsxSource = (file: string, source: string): ts.SourceFile =>
  ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);

export const unwrapExpression = (expression: ts.Expression): ts.Expression => {
  let current = expression;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
};

export const stringLiteralText = (node: ts.Node | undefined): string | null => {
  if (!node) return null;
  const candidate = ts.isExpression(node) ? unwrapExpression(node) : node;
  return ts.isStringLiteralLike(candidate) ? candidate.text : null;
};

export const propertyNameText = (name: ts.PropertyName): string | null => {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return name.text;
  if (ts.isComputedPropertyName(name)) {
    const inner = unwrapExpression(name.expression);
    if (ts.isStringLiteralLike(inner)) return inner.text;
  }
  return null;
};

export const memberAccessName = (
  expression: ts.Expression,
): { object: ts.Expression; name: string } | null => {
  if (ts.isPropertyAccessExpression(expression)) {
    return { object: expression.expression, name: expression.name.text };
  }
  if (ts.isElementAccessExpression(expression)) {
    const argument = unwrapExpression(expression.argumentExpression);
    if (ts.isStringLiteralLike(argument)) {
      return { object: expression.expression, name: argument.text };
    }
  }
  return null;
};

export const callNameOf = (call: ts.CallExpression): string | null => {
  const callee = unwrapExpression(call.expression);
  if (ts.isIdentifier(callee)) return callee.text;
  const access = memberAccessName(callee);
  return access ? access.name : null;
};

export const enclosingDeclarationName = (node: ts.Node, sourceFile: ts.SourceFile): string => {
  let current: ts.Node | undefined = node.parent;
  while (current) {
    if (ts.isFunctionDeclaration(current) && current.name) return current.name.text;
    if (ts.isMethodDeclaration(current)) return current.name.getText(sourceFile);
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name)) {
      const parentList = current.parent;
      const statement = parentList?.parent;
      const isFunctionInit =
        current.initializer !== undefined &&
        (ts.isArrowFunction(unwrapExpression(current.initializer)) ||
          ts.isFunctionExpression(unwrapExpression(current.initializer)));
      const isTopLevel = statement?.parent && ts.isSourceFile(statement.parent);
      if (isFunctionInit || isTopLevel) return current.name.text;
    }
    current = current.parent;
  }
  return '<module>';
};

export const hasDeclareModifier = (node: ts.HasModifiers): boolean =>
  Boolean(
    ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.DeclareKeyword),
  );
