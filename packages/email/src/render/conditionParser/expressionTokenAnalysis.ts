/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type Condition,
  describeCategorization,
  describeValue,
  FieldKind,
  type Lens,
  type LensNarrowing,
  listBindings,
  listItems,
  type ValueDescription,
  type ValueExpression,
  validateCategorization,
  validateValue,
  valueExpressionShape,
} from '@inixiative/json-rules';
import { dateExpressionReferences } from '@template/email/render/conditionParser/datetimeTokenProblems';
import type { ExpressionToken } from '@template/email/render/conditionParser/expressionTokenAt';
import { ruleFieldPaths } from '@template/email/rules/ruleFieldPaths';
import { hasUnsafePathSegment } from '@template/shared/utils/hasUnsafePathSegment';
import { isPlainObject } from 'es-toolkit';

const aggregateConditionOf = (node: Record<string, unknown>): Condition | undefined => {
  if (typeof node.field !== 'string' || !node.field) return undefined;
  if (node.condition === undefined && node.filter === undefined) return undefined;
  return {
    field: node.field,
    arrayOperator: 'any',
    condition: (node.condition as Condition | undefined) ?? true,
    ...(node.filter !== undefined ? { filter: node.filter as Condition } : {}),
  } as Condition;
};

const isDateLiteralObject = (value: Record<string, unknown>): boolean =>
  valueExpressionShape(value) === 'date';

type InspectedExpression = {
  conditions: Condition[];
  paths: string[];
  hasBind: boolean;
  hasObjectLiteral: boolean;
};

const walkValueExpression = (expr: unknown, out: InspectedExpression): void => {
  const shape = valueExpressionShape(expr);
  if (shape === 'literal' || shape === null) return;
  if (shape === 'list') {
    for (const item of listItems(expr)) walkValueExpression(item, out);
    return;
  }
  const node = expr as Record<string, unknown>;
  if (shape === 'date') {
    const refs = dateExpressionReferences(node);
    out.paths.push(...refs.paths);
    if (refs.hasBind) out.hasBind = true;
    return;
  }
  if (shape === 'source') {
    if (typeof node.path === 'string' && node.path) out.paths.push(node.path);
    if ('bind' in node || 'bindOptional' in node) out.hasBind = true;
    if (isPlainObject(node.value)) {
      const valueObj = node.value as Record<string, unknown>;
      if (isDateLiteralObject(valueObj)) {
        const refs = dateExpressionReferences(valueObj);
        out.paths.push(...refs.paths);
        if (refs.hasBind) out.hasBind = true;
      } else {
        out.hasObjectLiteral = true;
      }
    }
    if (isPlainObject(node.offset)) {
      const offset = node.offset as Record<string, unknown>;
      if (typeof offset.path === 'string' && offset.path) out.paths.push(offset.path);
      if ('bind' in offset || 'bindOptional' in offset) out.hasBind = true;
      if (isPlainObject(offset.value)) {
        const refs = dateExpressionReferences(offset.value as Record<string, unknown>);
        out.paths.push(...refs.paths);
        if (refs.hasBind) out.hasBind = true;
      }
    }
    return;
  }
  if (shape === 'if') {
    if (node.if !== undefined) {
      const cond = node.if as Condition;
      out.conditions.push(cond);
      if (listBindings(cond).length > 0) out.hasBind = true;
      out.paths.push(...ruleFieldPaths(cond, new Map()));
    }
    if (node.then !== undefined) walkValueExpression(node.then, out);
    if (node.else !== undefined) walkValueExpression(node.else, out);
    return;
  }
  if (shape === 'aggregate') {
    if (typeof node.field === 'string' && node.field) {
      out.paths.push(node.field);
      const aggregate = node.aggregate as { field?: unknown } | undefined;
      if (isPlainObject(aggregate) && typeof aggregate.field === 'string' && aggregate.field) {
        out.paths.push(`${node.field}.${aggregate.field}`);
      }
      if (Array.isArray(node.orderBy)) {
        for (const entry of node.orderBy as { field?: unknown }[]) {
          if (isPlainObject(entry) && typeof entry.field === 'string' && entry.field) {
            out.paths.push(`${node.field}.${entry.field}`);
          }
        }
      }
    }
    const cond = aggregateConditionOf(node);
    if (cond) {
      out.conditions.push(cond);
      if (listBindings(cond).length > 0) out.hasBind = true;
      out.paths.push(...ruleFieldPaths(cond, new Map()));
    }
  }
};

export const inspectExpressionToken = (token: ExpressionToken): InspectedExpression => {
  const out: InspectedExpression = {
    conditions: [],
    paths: [],
    hasBind: false,
    hasObjectLiteral: false,
  };
  if (token.kind === 'value') {
    if (token.hasExpression) walkValueExpression(token.expression, out);
    return out;
  }
  const cat = token.categorization;
  if (!cat || !Array.isArray(cat.cases)) return out;
  for (const item of cat.cases) {
    if (!isPlainObject(item)) continue;
    if (item.if !== undefined) {
      out.conditions.push(item.if);
      if (listBindings(item.if).length > 0) out.hasBind = true;
      out.paths.push(...ruleFieldPaths(item.if, new Map()));
    }
    if (item.then !== undefined) walkValueExpression(item.then, out);
  }
  if (cat.default !== undefined) walkValueExpression(cat.default, out);
  return out;
};

export const expressionTokenConditions = (token: ExpressionToken): Condition[] =>
  inspectExpressionToken(token).conditions;

export const expressionTokenPaths = (token: ExpressionToken): string[] =>
  inspectExpressionToken(token).paths;

export type ExpressionTokenAnalysis = {
  problems: string[];
  inspected?: InspectedExpression;
  description?: ValueDescription;
};

const validateShape = (token: ExpressionToken): string[] | null => {
  if (token.kind === 'value') {
    if (!token.hasExpression) return null;
    const checked = validateValue(token.expression);
    return checked.ok
      ? []
      : checked.errors.map((issue) => `has an invalid value expression: ${issue.message}`);
  }
  if (token.categorization === undefined) return null;
  const checked = validateCategorization(token.categorization);
  return checked.ok
    ? []
    : checked.errors.map((issue) => `has an invalid categorization: ${issue.message}`);
};

const describeToken = (
  token: ExpressionToken,
  surfaceLens: Lens | LensNarrowing,
): ValueDescription =>
  token.kind === 'value'
    ? describeValue(token.expression as ValueExpression, surfaceLens)
    : describeCategorization(
        token.categorization as NonNullable<typeof token.categorization>,
        surfaceLens,
      );

const lenslessProblems = (token: ExpressionToken): string[] => {
  if (token.kind === 'value') {
    const shape = valueExpressionShape(token.expression);
    if (shape === 'date') return ['produces a date/time — use {{datetime ...}} to format dates'];
    if (shape === 'list' && token.join === undefined) {
      return ['produces a list — add join=", " to format it'];
    }
    return [];
  }
  return token.categorization?.match === 'all' && token.join === undefined
    ? ['produces a list — add join=", " to format it']
    : [];
};

export const analyzeExpressionToken = (
  token: ExpressionToken,
  surfaceLens?: Lens | LensNarrowing,
): ExpressionTokenAnalysis => {
  const problems: string[] = [...(token.errors ?? [])];
  const shapeProblems = validateShape(token);
  if (shapeProblems === null) return { problems };
  if (shapeProblems.length > 0) {
    problems.push(...shapeProblems);
    return { problems };
  }

  const inspected = inspectExpressionToken(token);
  if (inspected.hasBind) problems.push('does not support bindings');
  if (inspected.hasObjectLiteral) problems.push('cannot render an object literal');
  for (const path of inspected.paths) {
    if (hasUnsafePathSegment(path)) problems.push(`path "${path}" addresses a prototype key`);
  }

  if (!surfaceLens) {
    problems.push(...lenslessProblems(token));
    return { problems, inspected };
  }

  const description = describeToken(token, surfaceLens);
  for (const issue of description.errors) {
    if (issue.code === 'untyped_binding') continue;
    problems.push(`${issue.path}: ${issue.message}`);
  }
  if (description.type) {
    if (description.type.kind === FieldKind.DateTime) {
      problems.push('produces a date/time — use {{datetime ...}} to format dates');
    } else if (description.type.isList && token.join === undefined) {
      problems.push('produces a list — add join=", " to format it');
    } else if (!description.type.isList && token.join !== undefined) {
      problems.push('produces a single value — remove join=');
    }
  }

  return { problems, inspected, description };
};
