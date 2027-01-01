/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { EACH, IF } from '@template/email/render/conditionParser/grammar';
import { isUsableLoopBindingName } from '@template/email/render/conditionParser/isUsableLoopBindingName';
import { nextTemplateBlockAt } from '@template/email/render/conditionParser/nextTemplateBlockAt';
import { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
import { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
import type {
  Branch,
  EachBlock,
  IfBlock,
  ParseBlockOptions,
} from '@template/email/render/conditionParser/types';
import { type BindingChain, resolveBindingPath } from '@template/email/rules/resolveBindingPath';

export type TemplateBlockScope<S> = { bindings: BindingChain; state: S; offset?: number };

export type TemplateBlockPosition = {
  blockIndex: number;
  openIdx: number;
  from: number;
  to: number;
};

export type TemplateLoop = { iterated: string | undefined; bindings: BindingChain };

export type TemplateBlockVisitor<S> = {
  text?: (text: string, scope: TemplateBlockScope<S>, from: number) => void;
  unterminated?: (
    kind: 'if' | 'each',
    position: TemplateBlockPosition,
    scope: TemplateBlockScope<S>,
  ) => void;
  ifBlock?: (block: IfBlock, position: TemplateBlockPosition, scope: TemplateBlockScope<S>) => void;
  branch?: (
    branch: Branch,
    branchIndex: number,
    position: TemplateBlockPosition,
    scope: TemplateBlockScope<S>,
  ) => S | undefined;
  loop?: (
    block: EachBlock,
    loop: TemplateLoop,
    position: TemplateBlockPosition,
    scope: TemplateBlockScope<S>,
  ) => S | undefined;
};

export const visitTemplateBlocks = <S = undefined>(
  content: string,
  visitor: TemplateBlockVisitor<S>,
  scope: TemplateBlockScope<S> = { bindings: new Map(), state: undefined as S },
  options?: ParseBlockOptions,
): void => {
  const offset = scope.offset ?? 0;
  let i = 0;
  let blockIndex = 0;
  while (i < content.length) {
    const nextBlock = nextTemplateBlockAt(content, i);
    if (!nextBlock) break;
    const { kind, openIdx } = nextBlock;
    const openPosition = { blockIndex, openIdx, from: offset + openIdx, to: offset + openIdx };
    blockIndex++;

    visitor.text?.(content.slice(i, openIdx), scope, offset + i);

    if (kind === 'if') {
      const block = parseIfBlock(content, openIdx, options);
      if (!block) {
        visitor.unterminated?.('if', openPosition, scope);
        i = openIdx + IF.length;
        continue;
      }
      const position: TemplateBlockPosition = { ...openPosition, to: offset + block.end };
      visitor.ifBlock?.(block, position, scope);
      block.branches.forEach((branch, branchIndex) => {
        const state = visitor.branch?.(branch, branchIndex, position, scope) ?? scope.state;
        visitTemplateBlocks(
          branch.body,
          visitor,
          {
            bindings: scope.bindings,
            state,
            offset: offset + branch.bodyStart,
          },
          options,
        );
      });
      i = block.end;
      continue;
    }

    const block = parseEachBlock(content, openIdx, options);
    if (!block) {
      visitor.unterminated?.('each', openPosition, scope);
      i = openIdx + EACH.length;
      continue;
    }
    const position: TemplateBlockPosition = { ...openPosition, to: offset + block.end };
    const iterated = resolveBindingPath(block.path, scope.bindings);
    const bindings: BindingChain = new Map(scope.bindings);
    if (isUsableLoopBindingName(block.as)) bindings.set(block.as, iterated);
    if (isUsableLoopBindingName(block.index)) bindings.set(block.index, undefined);
    const state = visitor.loop?.(block, { iterated, bindings }, position, scope) ?? scope.state;
    visitTemplateBlocks(
      block.body,
      visitor,
      { bindings, state, offset: offset + block.bodyStart },
      options,
    );
    i = block.end;
  }

  visitor.text?.(content.slice(i), scope, offset + i);
};
