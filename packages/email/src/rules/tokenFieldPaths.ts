/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  datetimeTokenPaths,
  expressionTokenPaths,
  RESERVED_SCOPE_ROOTS,
  TOKEN_PATTERN,
  visitTextSegments,
} from '@template/email/render/conditionParser';
import { type BindingChain, resolveBindingPath } from '@template/email/rules/resolveBindingPath';

export type TokenFieldPath = { path: string; index: number; length: number };

export const tokenFieldPaths = (text: string, bindings: BindingChain): TokenFieldPath[] => {
  const out: TokenFieldPath[] = [];
  const add = (path: string, index: number, length: number): void => {
    const root = path.split('.')[0] ?? '';
    if (!RESERVED_SCOPE_ROOTS.has(root) && !bindings.has(root)) return;
    const resolved = resolveBindingPath(path, bindings);
    if (resolved?.includes('.')) out.push({ path: resolved, index, length });
  };
  visitTextSegments(text, {
    text: (slice, from) => {
      for (const match of slice.matchAll(TOKEN_PATTERN)) {
        add(match[0].slice(2, -2), from + match.index, match[0].length);
      }
    },
    datetime: (token) => {
      for (const path of datetimeTokenPaths(token)) add(path, token.start, token.end - token.start);
    },
    value: (token) => {
      for (const path of expressionTokenPaths(token))
        add(path, token.start, token.end - token.start);
    },
    categorize: (token) => {
      for (const path of expressionTokenPaths(token))
        add(path, token.start, token.end - token.start);
    },
  });
  return out;
};
