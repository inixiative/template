/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses none
 */
import type { TokenIssue } from '@template/email/errors/TokenValidationError';
import {
  analyzeExpressionToken,
  datetimeTokenLabel,
  datetimeTokenPaths,
  datetimeTokenProblems,
  type ExpressionToken,
  expressionTokenLabel,
  RESERVED_SCOPE_ROOTS,
  TOKEN_PATTERN,
  visitTemplateBlocks,
  visitTextSegments,
} from '@template/email/render/conditionParser';
import { presenceRule } from '@template/email/render/presenceRule';
import { SYSTEM_TOKENS } from '@template/email/render/systemTokens';
import { emailExpressionSurface, splitRoot } from '@template/email/rules/emailLens';
import { isRailProvidedSystemField } from '@template/email/rules/railProvidedSystemFields';
import { replaceLoopBindingsWithAbsolutePaths } from '@template/email/rules/replaceLoopBindingsWithAbsolutePaths';
import { type BindingChain, resolveBindingPath } from '@template/email/rules/resolveBindingPath';
import { offsetsOfUnrecognizedMustaches } from '@template/email/validations/validateTokens/offsetsOfUnrecognizedMustaches';
import { pathsGuaranteedPresentByRule } from '@template/email/validations/validateTokens/pathsGuaranteedPresentByRule';
import { emailTokenPathKind } from '@template/email/validations/validateTokens/tokenPathKind';
import type { ValidateTokensOptions } from '@template/email/validations/validateTokens/types';
import { hasUnsafePathSegment } from '@template/shared/utils/hasUnsafePathSegment';
import { isPlainObject } from 'es-toolkit';

const SYSTEM_TOKEN_NAMES = new Set<string>(SYSTEM_TOKENS.map(({ name }) => name));

type Walk = {
  bindings: BindingChain;
  eachRoots: Set<string>;
  guarded: Set<string>;
  issues: TokenIssue[];
  options: ValidateTokensOptions;
};

const segmentCount = (path: string): number => path.split('.').length;

const isGuarded = (path: string, optionalDepth: number, guarded: Set<string>): boolean => {
  for (const guard of guarded) {
    if (path !== guard && !path.startsWith(`${guard}.`)) continue;
    if (segmentCount(guard) >= optionalDepth) return true;
  }
  return false;
};

const tokenProblem = (
  token: string,
  root: string,
  segments: string,
  walk: Walk,
): string | undefined => {
  if (hasUnsafePathSegment(token)) return 'addresses a prototype key';

  if (root === 'system' && !walk.options.lens) {
    const name = segments.slice(1);
    if (!name.includes('.') && (SYSTEM_TOKEN_NAMES.has(name) || isRailProvidedSystemField(name)))
      return undefined;
    return 'is not a system token the rail provides';
  }

  const viaEach = walk.bindings.has(root);
  if (!viaEach && !RESERVED_SCOPE_ROOTS.has(root)) {
    return 'names no scope root (sender, recipient, data, system) or enclosing {{#each}} binding';
  }
  const resolved = resolveBindingPath(token, walk.bindings);
  if (resolved === undefined) return segments ? 'reads a field off a loop index' : undefined;
  if (!walk.options.lens) return undefined;

  const kind = emailTokenPathKind(resolved, walk.options.lens, walk.eachRoots.has(root) || viaEach);
  switch (kind.kind) {
    case 'missing':
      return `"${resolved}" is not provided by this template's lens`;
    case 'pastScalar':
      return `"${resolved}" reads through a scalar`;
    case 'listWithoutEach':
      return `"${resolved}" reads through a list — iterate it with {{#each}}`;
    case 'object':
      return viaEach && !segments
        ? 'names the loop element, which is an object — pick a field'
        : `"${resolved}" is an object, not a value — pick a field`;
    case 'ok':
      if (viaEach && !segments && !kind.scalarList)
        return 'names the loop element, which is an object — pick a field';
      if (!viaEach && kind.scalarList) return `"${resolved}" is a list — iterate it with {{#each}}`;
      if (kind.optionalDepth > 0 && !isGuarded(resolved, kind.optionalDepth, walk.guarded)) {
        return `"${resolved}" may be empty — guard it with {{#if rule=${JSON.stringify(presenceRule(resolved))}}} … {{else}} … {{/if}}`;
      }
      return undefined;
  }
};

const checkPlainTokens = (slice: string, walk: Walk): void => {
  for (const match of slice.matchAll(TOKEN_PATTERN)) {
    const root = match[1];
    const segments = match[2] ?? '';
    if (!root) continue;
    const token = `${root}${segments}`;
    const message = tokenProblem(token, root, segments, walk);
    if (message) walk.issues.push({ path: `{{${token}}}`, message });
  }
};

const singlePathOf = (token: ExpressionToken): string | undefined => {
  if (token.kind !== 'value' || !token.hasExpression || !isPlainObject(token.expression))
    return undefined;
  const node = token.expression as Record<string, unknown>;
  return Object.keys(node).length === 1 && typeof node.path === 'string' ? node.path : undefined;
};

const checkExpressionToken = (token: ExpressionToken, walk: Walk): void => {
  const label = expressionTokenLabel(token);
  const surfaceLens = walk.options.lens
    ? emailExpressionSurface(walk.options.lens, walk.bindings)
    : undefined;
  const { problems, description } = analyzeExpressionToken(token, surfaceLens);
  for (const problem of problems) {
    walk.issues.push({ path: label, message: `${label} ${problem}` });
  }
  if (problems.length > 0 || !description?.type || description.type.isList) return;

  const singlePath = singlePathOf(token);
  if (singlePath && walk.options.lens) {
    const resolved = resolveBindingPath(singlePath, walk.bindings);
    if (resolved) {
      const root = splitRoot(singlePath).root;
      const viaEach = walk.bindings.has(root);
      const kind = emailTokenPathKind(
        resolved,
        walk.options.lens,
        walk.eachRoots.has(root) || viaEach,
      );
      if (kind.kind === 'ok' && kind.optionalDepth > 0) {
        if (!isGuarded(resolved, kind.optionalDepth, walk.guarded)) {
          walk.issues.push({
            path: label,
            message: `${label} "${resolved}" may be empty — guard it with {{#if rule=${JSON.stringify(presenceRule(resolved))}}} … {{else}} … {{/if}} or provide a fallback`,
          });
        }
        return;
      }
      if (kind.kind === 'ok') return;
    }
  }

  if (!description.type.nullable) return;

  walk.issues.push({
    path: label,
    message: `${label} may evaluate to empty — add a default or else fallback (e.g. "")`,
  });
};

const checkText = (text: string, walk: Walk): void => {
  visitTextSegments(text, {
    text: (slice) => checkPlainTokens(slice, walk),
    value: (token) => checkExpressionToken(token, walk),
    categorize: (token) => checkExpressionToken(token, walk),
    datetime: (token) => {
      const label = datetimeTokenLabel(token);
      for (const problem of datetimeTokenProblems(token)) {
        walk.issues.push({ path: label, message: `{{datetime}} ${problem}` });
      }
      if (
        token.target?.kind === 'path' &&
        walk.bindings.has(splitRoot(token.target.path).root) &&
        resolveBindingPath(token.target.path, walk.bindings) === undefined
      ) {
        const { rest } = splitRoot(token.target.path);
        walk.issues.push({
          path: label,
          message: rest
            ? 'reads a field off a loop index'
            : 'names a loop index, which is a number, not a date',
        });
      }
      for (const path of datetimeTokenPaths(token)) {
        if (
          token.target?.kind === 'path' &&
          path === token.target.path &&
          walk.bindings.has(splitRoot(path).root) &&
          resolveBindingPath(path, walk.bindings) === undefined
        ) {
          continue;
        }
        const { root, rest } = splitRoot(path);
        const message = tokenProblem(path, root, rest ? `.${rest}` : '', walk);
        if (message) walk.issues.push({ path: label, message });
      }
    },
  });
};

const walkContent = (content: string, walk: Omit<Walk, 'bindings'>): void =>
  visitTemplateBlocks(
    content,
    {
      text: (text, { bindings, state }) => checkText(text, { ...state, bindings }),
      branch: ({ kind, rule }, _branchIndex, _position, { bindings, state }) => {
        const guarded = new Set(state.guarded);
        if (kind !== 'else' && rule !== undefined) {
          const judged = replaceLoopBindingsWithAbsolutePaths(rule, bindings);
          if (judged) for (const guard of pathsGuaranteedPresentByRule(judged)) guarded.add(guard);
        }
        return { ...state, guarded };
      },
      loop: ({ as }, _loop, { openIdx }, { state }) => {
        if (state.options.isSubject) {
          state.issues.push({
            path: `offset ${openIdx}`,
            message: '{{#each}} is not allowed in the subject line',
          });
        }
        const eachRoots = new Set(state.eachRoots);
        if (as) eachRoots.add(as);
        return { ...state, eachRoots };
      },
    },
    { bindings: new Map(), state: walk },
  );

export const tokenIssues = (content: string, options: ValidateTokensOptions = {}): TokenIssue[] => {
  const issues: TokenIssue[] = [];
  for (const offset of offsetsOfUnrecognizedMustaches(content)) {
    issues.push({
      path: `offset ${offset}`,
      message: `"${content.slice(offset, offset + 24)}" is not a token or block the engine understands`,
    });
  }
  walkContent(content, {
    eachRoots: new Set(),
    guarded: new Set(),
    issues,
    options,
  });
  return issues;
};
