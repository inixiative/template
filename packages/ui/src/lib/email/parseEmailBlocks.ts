/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { canNestMjml } from '@template/email/render/mjmlNesting';
import { type MjmlTag, scanTags } from '@template/email/render/scanTags';
import type { EmailBlock } from '@template/ui/lib/email/emailBlockTypes';
import { emailLeafBlock } from '@template/ui/lib/email/emailLeafBlock';
import { protectedEmailSource } from '@template/ui/lib/email/protectedEmailSource';

const containers = new Set([
  'mj-body',
  'mj-wrapper',
  'mj-section',
  'mj-group',
  'mj-column',
  'mj-hero',
]);
const leafParents = new Set(['mj-column', 'mj-hero']);
const protectedBlock = (source: string, from: number, to: number): EmailBlock => {
  const raw = source.slice(from, to);
  const text = raw.trim();
  const range = {
    from: from + raw.indexOf(text),
    to: from + raw.trimEnd().length,
  };
  const match = /^\{\{#(component|slot):([a-z0-9-]+)/.exec(text);
  if (match) return { ...range, kind: match[1] === 'slot' ? 'slot' : 'component', label: match[2] };
  if (text.startsWith('{{#if')) return { ...range, kind: 'condition' };
  if (text.startsWith('{{#each')) return { ...range, kind: 'loop' };
  return { ...range, kind: 'custom' };
};

export const parseEmailBlocks = (source: string) => {
  const masked = protectedEmailSource(source);
  if (masked === null) return null;
  const tags = scanTags(masked).filter((tag) => tag.name.startsWith('mj-'));
  const bodies = tags.filter((tag) => tag.name === 'mj-body');
  const [body, end] = bodies;
  if (
    bodies.length !== 2 ||
    !body ||
    !end ||
    body.isSelfClose ||
    body.isClose ||
    !end.isClose ||
    end.to < 0 ||
    body.to < 0 ||
    end.from < body.to
  )
    return null;
  const blocks: EmailBlock[] = [];
  const stack = [body];
  let insertAt = end.from;
  let wrap = true;
  let cursor = body.to;
  let leaf: MjmlTag | undefined;
  for (const tag of tags) {
    if (tag.from < body.to || tag.from > end.from) continue;
    const parent = stack.at(-1);
    if (!parent || tag.to === -1) return null;
    if (leaf) {
      if (tag.name !== leaf.name && canNestMjml(leaf.name, tag.name)) continue;
      if (tag.name !== leaf.name || !tag.isClose) return null;
      blocks.push(emailLeafBlock(source, leaf, tag, parent.from));
      leaf = undefined;
      cursor = tag.to;
      continue;
    }
    if (source.slice(cursor, tag.from).trim())
      blocks.push(protectedBlock(source, cursor, tag.from));
    cursor = tag.to;
    if (tag.isClose) {
      if (parent.name !== tag.name) return null;
      stack.pop();
      if (wrap && leafParents.has(parent.name)) {
        insertAt = tag.from;
        wrap = false;
      }
      continue;
    }
    if (!canNestMjml(parent.name, tag.name)) return null;
    if (containers.has(tag.name) && !tag.isSelfClose) {
      stack.push(tag);
      continue;
    }
    if (tag.isSelfClose) blocks.push(emailLeafBlock(source, tag, tag, parent.from));
    else leaf = tag;
  }
  if (stack.length || leaf) return null;
  return { blocks, insertAt, wrap };
};
