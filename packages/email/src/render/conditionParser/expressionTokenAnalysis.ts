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
import type { ExpressionToken } from '@template/email/render/conditionParser/expressionTokenAt';
import { ruleFieldPaths } from '@template/email/rules/ruleFieldPaths';
import { hasUnsafePathSegment } from '@template/shared/utils/hasUnsafePathSegment';
import { isPlainObject } from 'es-toolkit';

const dateExprRefs = (expr: Record<string, unknown>): { paths: string[]; hasBind: boolean } => {
  const paths: string[] = [];
  let hasBind = false;
  for (const direction of ['ahead', 'ago'] as const) {
    const units = expr[direction];
    if (!isPlainObject(units)) continue;
    for (const amount of Object.values(units as Record<string, unknown>)) {
      if (!isPlainObject(amount)) continue;
      const source = amount as Record<string, unknown>;
      if (typeof source.path === 'string' && source.path) paths.push(source.path);
      if ('bind' in source || 'bindOptional' in source) hasBind = true;
    }
  }
  return { paths, hasBind };
};

const aggregateConditionOf = (node: Record<string, unknown>): Condition | undefined => {
  if (typeof node.field !== 'string' || !node.field) return undefined;
  if (node.condition === undefined && node.filter === undefined) return undefined;
  return {
    field: node.field,
    arrayOperator: 'any',
    ...(node.condition !== undefined ? { condition: node.condition as Condition } : {}),
    ...(node.filter !== undefined ? { filter: node.filter as Condition } : {}),
  } as Condition;
};

const walkValueExpression = (
  expr: unknown,
  out: { conditions: Condition[]; paths: string[]; hasBind: boolean },
): void => {
  const shape = valueExpressionShape(expr);
  if (shape === 'literal' || shape === null) return;
  if (shape === 'list') {
    for (const item of listItems(expr)) walkValueExpression(item, out);
    return;
  }
  const node = expr as Record<string, unknown>;
  if (shape === 'date') {
    const refs = dateExprRefs(node);
    out.paths.push(...refs.paths);
    if (refs.hasBind) out.hasBind = true;
    return;
  }
  if (shape === 'source') {
    if (typeof node.path === 'string' && node.path) out.paths.push(node.path);
    if ('bind' in node || 'bindOptional' in node) out.hasBind = true;
    if (isPlainObject(node.value)) {
      const refs = dateExprRefs(node.value as Record<string, unknown>);
      out.paths.push(...refs.paths);
      if (refs.hasBind) out.hasBind = true;
    }
    if (isPlainObject(node.offset)) {
      const offset = node.offset as Record<string, unknown>;
      if (typeof offset.path === 'string' && offset.path) out.paths.push(offset.path);
      if ('bind' in offset || 'bindOptional' in offset) out.hasBind = true;
      if (isPlainObject(offset.value)) {
        const refs = dateExprRefs(offset.value as Record<string, unknown>);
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

const inspectExpressionToken = (
  token: ExpressionToken,
): { conditions: Condition[]; paths: string[]; hasBind: boolean } => {
  const out = { conditions: [] as Condition[], paths: [] as string[], hasBind: false };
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
  description?: ValueDescription;
};

export const analyzeExpressionToken = (
  token: ExpressionToken,
  surfaceLens?: Lens | LensNarrowing,
): ExpressionTokenAnalysis => {
  const problems: string[] = [...(token.errors ?? [])];

  if (token.kind === 'value') {
    if (!token.hasExpression) return { problems };
    const checked = validateValue(token.expression);
    if (!checked.ok) {
      for (const issue of checked.errors) {
        problems.push(`has an invalid value expression: ${issue.message}`);
      }
      return { problems };
    }
    const inspected = inspectExpressionToken(token);
    if (inspected.hasBind) {
      problems.push('does not support bindings');
    }
    for (const path of inspected.paths) {
      if (hasUnsafePathSegment(path)) problems.push(`path "${path}" addresses a prototype key`);
    }
    if (!surfaceLens) {
      const shape = valueExpressionShape(token.expression);
      if (shape === 'date') {
        problems.push('produces a date/time — use {{datetime ...}} to format dates');
      } else if (shape === 'list' && token.join === undefined) {
        problems.push('produces a list — add join=", " to format it');
      }
      return { problems };
    }

    const description = describeValue(token.expression as ValueExpression, surfaceLens);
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
    return { problems, description };
  }

  if (token.categorization === undefined) return { problems };
  const checked = validateCategorization(token.categorization);
  if (!checked.ok) {
    for (const issue of checked.errors) {
      problems.push(`has an invalid categorization: ${issue.message}`);
    }
    return { problems };
  }
  const inspected = inspectExpressionToken(token);
  if (inspected.hasBind) {
    problems.push('does not support bindings');
  }
  for (const path of inspected.paths) {
    if (hasUnsafePathSegment(path)) problems.push(`path "${path}" addresses a prototype key`);
  }
  if (!surfaceLens) {
    if (token.categorization.match === 'all' && token.join === undefined) {
      problems.push('produces a list — add join=", " to format it');
    }
    return { problems };
  }

  const description = describeCategorization(token.categorization, surfaceLens);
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
  return { problems, description };
};
