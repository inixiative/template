/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses primitive:shared
 */
import type { Condition } from '@inixiative/json-rules';
import { visitTemplateBlocks } from '@template/email/render/conditionParser';
import type { BindingChain } from '@template/email/rules/resolveBindingPath';
import { ruleFieldPaths } from '@template/email/rules/ruleFieldPaths';
import { tokenFieldPaths } from '@template/email/rules/tokenFieldPaths';

type CollectedPaths = {
  fieldPaths: Set<string>;
  eachLoopPaths: Set<string>;
  rulePaths: Set<string>;
};

const collectRuleFieldPaths = (
  rule: Condition,
  bindings: BindingChain,
  out: CollectedPaths,
): void => {
  for (const path of ruleFieldPaths(rule, bindings)) {
    out.fieldPaths.add(path);
    out.rulePaths.add(path);
  }
};

const collectTokenPaths = (text: string, bindings: BindingChain, out: Set<string>): void => {
  for (const { path } of tokenFieldPaths(text, bindings)) out.add(path);
};

const collectFromContent = (content: string, out: CollectedPaths): void =>
  visitTemplateBlocks(content, {
    text: (text, { bindings }) => collectTokenPaths(text, bindings, out.fieldPaths),
    branch: ({ rule }, _branchIndex, _position, { bindings }) => {
      if (rule) collectRuleFieldPaths(rule, bindings, out);
    },
    loop: ({ filter }, { iterated, bindings }) => {
      if (iterated) {
        out.fieldPaths.add(iterated);
        out.eachLoopPaths.add(iterated);
      }
      if (filter) collectRuleFieldPaths(filter, bindings, out);
    },
  });

export const collectHydrationPaths = (
  content: string,
): { fieldPaths: string[]; eachLoopPaths: string[]; rulePaths: string[] } => {
  const out: CollectedPaths = {
    fieldPaths: new Set(),
    eachLoopPaths: new Set(),
    rulePaths: new Set(),
  };
  collectFromContent(content, out);
  return {
    fieldPaths: [...out.fieldPaths],
    eachLoopPaths: [...out.eachLoopPaths],
    rulePaths: [...out.rulePaths],
  };
};

export const collectConditionFieldPaths = (content: string): string[] =>
  collectHydrationPaths(content).fieldPaths;
