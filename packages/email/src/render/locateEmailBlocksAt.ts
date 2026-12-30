/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import { componentTagPattern } from '@template/email/render/blockTags';
import { eachMarkerAt } from '@template/email/render/conditionParser/eachMarkerAt';
import { EACH, END_EACH, IF } from '@template/email/render/conditionParser/grammar';
import { isUsableLoopBindingName } from '@template/email/render/conditionParser/isUsableLoopBindingName';
import { nextTemplateBlockAt } from '@template/email/render/conditionParser/nextTemplateBlockAt';
import { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
import { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
import type { Branch } from '@template/email/render/conditionParser/types';
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { MJML_CHILD_TAGS } from '@template/email/render/mjmlNesting';
import { scanTags } from '@template/email/render/scanTags';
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

export type EnclosingComponentOrSlot =
  | { kind: 'component'; slug: string; from: number; to: number }
  | { kind: 'slot'; name: string; isDefault: boolean; from: number; to: number };

export type EmailBlockLocation = {
  eachBlocks: EnclosingEachBlock[];
  ifBlock: EnclosingIfBlock | undefined;
  componentOrSlotStack: EnclosingComponentOrSlot[];
  mjmlParent: string | null;
};

const VOID_MJML_TAGS: ReadonlySet<string> = new Set(['mj-divider', 'mj-spacer', 'mj-image']);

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

const locateComponentOrSlotStack = (
  content: string,
  offset: number,
): EnclosingComponentOrSlot[] => {
  const stack: EnclosingComponentOrSlot[] = [];

  for (const match of content.matchAll(componentTagPattern())) {
    const from = match.index ?? 0;
    const to = from + match[0].length;
    if (to > offset) break;
    const [, marker, kind, name, modifier] = match;
    if (kind !== 'component' && kind !== 'slot') continue;
    if (!name) continue;
    if (marker === '#') {
      stack.push(
        kind === 'component'
          ? { kind: 'component', slug: name, from, to }
          : { kind: 'slot', name, isDefault: modifier === 'default', from, to },
      );
      continue;
    }
    const matchIndex = stack.findLastIndex((entry) =>
      entry.kind === 'component'
        ? kind === 'component' && entry.slug === name
        : kind === 'slot' && entry.name === name,
    );
    if (matchIndex !== -1) stack.splice(matchIndex);
  }

  return stack;
};

const locateMjmlParent = (content: string, offset: number): string | null => {
  const stack: string[] = [];

  for (const tag of scanTags(maskHtmlComments(content))) {
    if (tag.to === -1 || tag.to > offset) break;
    const name = tag.name.toLowerCase();
    if (!Object.hasOwn(MJML_CHILD_TAGS, name)) continue;
    if (tag.isSelfClose || VOID_MJML_TAGS.has(name)) continue;
    if (!tag.isClose) {
      stack.push(name);
      continue;
    }
    const index = stack.lastIndexOf(name);
    if (index !== -1) stack.splice(index);
  }

  return stack.at(-1) ?? null;
};

export const locateEmailBlocksAt = (content: string, offset: number): EmailBlockLocation => {
  const clamped = Math.max(0, Math.min(offset, content.length));
  const eachBlocks: EnclosingEachBlock[] = [];
  let ifBlock: EnclosingIfBlock | undefined;

  walkTemplateBlocksAt(content, 0, clamped, new Map(), eachBlocks, (found) => {
    ifBlock = found;
  });

  return {
    eachBlocks,
    ifBlock,
    componentOrSlotStack: locateComponentOrSlotStack(content, clamped),
    mjmlParent: locateMjmlParent(content, clamped),
  };
};
