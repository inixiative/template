/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses primitive:shared
 */
import {
  type Condition,
  categorize,
  evaluateValue,
  type ValueExpression,
} from '@inixiative/json-rules';
import {
  analyzeExpressionToken,
  type ExpressionToken,
  expressionTokenLabel,
} from '@template/email/render/conditionParser';
import { toRuleData } from '@template/email/render/evaluateTemplate/toRuleData';
import type {
  RuleErrorSink,
  Scope,
  TemplateEvaluationOptions,
} from '@template/email/render/evaluateTemplate/types';
import { emailExpressionSurface } from '@template/email/rules/emailExpressionSurface';
import { emailRuleReferences, emailRuleVocabulary } from '@template/email/rules/emailLens';
import {
  iteratesLens,
  loopFrames,
  loopIndices,
  opaqueLoopIssue,
  scopedRule,
} from '@template/email/rules/scopedRule';
import { branchOnRuleHealth } from '@template/shared/rules';
import { escape as escapeHtml, isNil } from 'es-toolkit';

const checkEmbeddedConditions = (
  conditions: readonly Condition[],
  scope: Scope,
  options: TemplateEvaluationOptions,
): string | null => {
  const { lens } = options;
  const frames = loopFrames(options.bindings ?? new Map());
  const lensed = iteratesLens(options.bindings, lens);

  for (const rule of conditions) {
    const opaque = opaqueLoopIssue(rule, options.bindings, lens);
    if (opaque !== undefined) return opaque;
    const scoped = scopedRule(rule, options.bindings, {
      lens,
      indices: options.bindings && loopIndices(scope, options.bindings),
    });
    if (scoped.issue !== undefined) return scoped.issue;
    if (frames.length && !lensed) continue;
    const degraded = branchOnRuleHealth(
      {
        lens: emailRuleVocabulary(lens),
        rule: scoped.rule,
        references: emailRuleReferences(lens, scoped.rule),
        existingTargets: options.existingTargets,
      },
      {
        degraded: (issues) => issues.map((issue) => issue.detail).join('; '),
        sound: () => null,
      },
    );
    if (degraded !== null) return degraded;
  }
  return null;
};

export const substituteExpressionToken = (
  token: ExpressionToken,
  scope: Scope,
  onError: RuleErrorSink | undefined,
  options: TemplateEvaluationOptions,
): string => {
  const label = expressionTokenLabel(token);
  const report = (detail: string): string => {
    onError?.({ kind: 'token', detail: `${label} ${detail}` });
    return '';
  };

  const surfaceLens = emailExpressionSurface(options.lens, options.bindings);
  const { problems, inspected } = analyzeExpressionToken(token, surfaceLens);
  if (problems.length > 0) {
    for (const problem of problems) report(problem);
    return '';
  }

  const ruleProblem = checkEmbeddedConditions(inspected?.conditions ?? [], scope, options);
  if (ruleProblem !== null) return report(ruleProblem);

  const data = toRuleData(scope);
  const evalOptions = options.now ? { now: options.now } : {};

  let result: unknown;
  try {
    result =
      token.kind === 'value'
        ? evaluateValue(token.expression as ValueExpression, data, evalOptions)
        : categorize(
            token.categorization as NonNullable<typeof token.categorization>,
            data,
            evalOptions,
          );
  } catch (err) {
    return report(err instanceof Error ? err.message : 'failed to evaluate');
  }

  if (Array.isArray(result)) {
    if (token.join === undefined) return report('produced a list without join=');
    const items: string[] = [];
    for (const item of result) {
      if (isNil(item)) continue;
      if (item instanceof Date) {
        return report('resolved to a date — use {{datetime ...}} to format dates');
      }
      if (typeof item === 'object' || typeof item === 'function') {
        return report('resolved to a non-primitive value');
      }
      items.push(escapeHtml(String(item)));
    }
    return items.join(escapeHtml(token.join));
  }

  if (isNil(result)) return '';
  if (result instanceof Date) {
    return report('resolved to a date — use {{datetime ...}} to format dates');
  }
  if (typeof result === 'object' || typeof result === 'function') {
    return report('resolved to a non-primitive value');
  }
  return escapeHtml(String(result));
};
