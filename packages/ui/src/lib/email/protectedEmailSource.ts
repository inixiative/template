/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { ParseBlocksError } from '@template/email/errors/ParseBlocksError';
import { BLOCK_TAG } from '@template/email/render/blockTags';
import { isStructurallyBalanced } from '@template/email/render/conditionParser/isStructurallyBalanced';
import { nextTemplateBlockAt } from '@template/email/render/conditionParser/nextTemplateBlockAt';
import { parseEachBlock } from '@template/email/render/conditionParser/parseEachBlock';
import { parseIfBlock } from '@template/email/render/conditionParser/parseIfBlock';
import { maskHtmlComments } from '@template/email/render/maskHtmlComments';
import { parseBlocks } from '@template/email/render/parseBlocks';

export const protectedEmailSource = (source: string) => {
  const text = maskHtmlComments(source);
  if (text.includes('<!--') || !isStructurallyBalanced(text)) return null;
  try {
    parseBlocks(text);
  } catch (error) {
    if (error instanceof ParseBlocksError) return null;
    throw error;
  }
  const spans: { from: number; to: number }[] = [];
  let depth = 0;
  let from = 0;
  for (const match of text.matchAll(BLOCK_TAG)) {
    if (match[1] === '#') {
      if (!depth) from = match.index;
      depth++;
      continue;
    }
    depth--;
    if (!depth) spans.push({ from, to: match.index + match[0].length });
  }
  let start = 0;
  while (true) {
    const next = nextTemplateBlockAt(text, start);
    if (!next) break;
    const parse = next.kind === 'each' ? parseEachBlock : parseIfBlock;
    const block = parse(text, next.openIdx);
    if (!block) return null;
    spans.push({ from: next.openIdx, to: block.end });
    start = block.end;
  }
  let masked = '';
  for (const span of spans.sort((a, b) => a.from - b.from)) {
    if (span.to <= masked.length) continue;
    if (span.from < masked.length) return null;
    masked += text.slice(masked.length, span.from) + ' '.repeat(span.to - span.from);
  }
  const result = masked + text.slice(masked.length);
  return /\{\{(?:#|\/|else)/.test(result) ? null : result;
};
