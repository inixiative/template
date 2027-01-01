/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import { eachMarkerAt } from '@template/email/render/conditionParser/eachMarkerAt';
import { EACH, END_EACH, IF } from '@template/email/render/conditionParser/grammar';
import { isUsableLoopBindingName } from '@template/email/render/conditionParser/isUsableLoopBindingName';
import { nextTemplateBlockAt } from '@template/email/render/conditionParser/nextTemplateBlockAt';
import { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
import { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
import type { Branch } from '@template/email/render/conditionParser/types';
import { type BindingChain, resolveBindingPath } from '@template/email/rules/resolveBindingPath';

export type OffsetRange = { from: number; to: number };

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
  ruleRange?: OffsetRange;
};

export type TemplateBlockLocation = {
  eachBlocks: EnclosingEachBlock[];
  ifBlock: EnclosingIfBlock | undefined;
};

const walkTemplateBlocksAt = (
  slice: string,
  base: number,
  offset: number,
  bindings: BindingChain,
  eachBlocks: EnclosingEachBlock[],
  setIfBlock: (block: EnclosingIfBlock) => void,
): void => {
  let cursor = 0;
  while (cursor < slice.length) {
    const nextBlock = nextTemplateBlockAt(slice, cursor);
    if (!nextBlock || base + nextBlock.openIdx >= offset) return;

    const { kind, openIdx } = nextBlock;

    if (kind === 'if') {
      const parsed = parseIfBlock(slice, openIdx, { unterminated: 'partial' });
      if (!parsed) {
        cursor = openIdx + IF.length;
        continue;
      }

      const hasElse = parsed.branches.some((branch) => branch.kind === 'else');
      for (const [branchIndex, branch] of parsed.branches.entries()) {
        const bodyFrom = base + branch.bodyStart;
        const bodyTo = bodyFrom + branch.body.length;
        if (offset >= bodyFrom && offset <= bodyTo) {
          setIfBlock({
            from: base + openIdx,
            to: parsed.unterminated ? undefined : base + parsed.end,
            branchIndex,
            branchCount: parsed.branches.length,
            branchKind: branch.kind,
            hasElse,
            rule: branch.rule,
            ruleRange: branch.ruleRange
              ? { from: base + branch.ruleRange.from, to: base + branch.ruleRange.to }
              : undefined,
          });
          walkTemplateBlocksAt(branch.body, bodyFrom, offset, bindings, eachBlocks, setIfBlock);
          return;
        }
      }

      if (parsed.unterminated) return;
      cursor = parsed.end;
      continue;
    }

    const marker = eachMarkerAt(slice, openIdx);
    if (!marker) {
      cursor = openIdx + EACH.length;
      continue;
    }

    const block = parseEachBlock(slice, openIdx);
    const bodyEnd = block ? block.end - END_EACH.length : slice.length;
    const bodyFrom = base + marker.next;
    const bodyTo = base + bodyEnd;

    if (offset >= bodyFrom && offset <= bodyTo) {
      const at = resolveBindingPath(marker.path, bindings);
      eachBlocks.push({
        path: marker.path,
        at,
        as: marker.as,
        index: marker.index,
      });
      const nextBindings: BindingChain = new Map(bindings);
      if (isUsableLoopBindingName(marker.as)) nextBindings.set(marker.as, at);
      if (isUsableLoopBindingName(marker.index)) nextBindings.set(marker.index, undefined);
      walkTemplateBlocksAt(
        slice.slice(marker.next, bodyEnd),
        bodyFrom,
        offset,
        nextBindings,
        eachBlocks,
        setIfBlock,
      );
      return;
    }

    if (!block) return;
    cursor = block.end;
  }
};

export const locateTemplateBlocksAt = (content: string, offset: number): TemplateBlockLocation => {
  const clamped = Math.max(0, Math.min(offset, content.length));
  const eachBlocks: EnclosingEachBlock[] = [];
  let ifBlock: EnclosingIfBlock | undefined;

  walkTemplateBlocksAt(content, 0, clamped, new Map(), eachBlocks, (found) => {
    ifBlock = found;
  });

  return { eachBlocks, ifBlock };
};
