/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import type { Branch, SourceRange } from '@template/email/render/conditionParser/types';
import { visitTemplateBlocks } from '@template/email/render/conditionParser/visitTemplateBlocks';
import { clamp } from 'es-toolkit';

export type EnclosingEachBlock = {
  path: string;
  at: string | undefined;
  as: string | undefined;
  index: string | undefined;
};

export type EnclosingIfBlock = {
  from: number;
  to: number | undefined;
  branchIndex: number;
  branchCount: number;
  branchKind: Branch['kind'];
  hasElse: boolean;
  rule?: Condition;
  ruleRange?: SourceRange;
};

export type TemplateBlockLocation = {
  eachBlocks: EnclosingEachBlock[];
  ifBlock: EnclosingIfBlock | undefined;
};

export const locateTemplateBlocksAt = (content: string, offset: number): TemplateBlockLocation => {
  const clampedOffset = clamp(offset, 0, content.length);
  const eachBlocks: EnclosingEachBlock[] = [];
  let ifBlock: EnclosingIfBlock | undefined;

  visitTemplateBlocks(
    content,
    {
      ifBlock: (block, position) => {
        const base = position.from - position.openIdx;
        const hasElse = block.branches.some((branch) => branch.kind === 'else');
        for (const [branchIndex, branch] of block.branches.entries()) {
          const bodyFrom = base + branch.bodyStart;
          const bodyTo = bodyFrom + branch.body.length;
          if (clampedOffset >= bodyFrom && clampedOffset <= bodyTo) {
            ifBlock = {
              from: position.from,
              to: block.unterminated ? undefined : position.to,
              branchIndex,
              branchCount: block.branches.length,
              branchKind: branch.kind,
              hasElse,
              rule: branch.rule,
              ruleRange: branch.ruleRange
                ? { from: base + branch.ruleRange.from, to: base + branch.ruleRange.to }
                : undefined,
            };
            return;
          }
        }
      },
      loop: (block, loop, position) => {
        const base = position.from - position.openIdx;
        const bodyFrom = base + block.bodyStart;
        const bodyTo = bodyFrom + block.body.length;
        if (clampedOffset >= bodyFrom && clampedOffset <= bodyTo) {
          eachBlocks.push({
            path: block.path,
            at: loop.iterated,
            as: block.as,
            index: block.index,
          });
        }
        return undefined;
      },
    },
    undefined,
    { unterminated: 'partial' },
  );

  return { eachBlocks, ifBlock };
};
