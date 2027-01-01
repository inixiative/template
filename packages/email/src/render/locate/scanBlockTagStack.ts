/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { componentTagPattern } from '@template/email/render/blockTags';
import { clamp } from 'es-toolkit';

export type EnclosingComponent = {
  slug: string;
  from: number;
  to: number;
};

export type EnclosingSlot = {
  name: string;
  isDefault: boolean;
  from: number;
  to: number;
};

type BlockTagEntry =
  | ({ kind: 'component' } & EnclosingComponent)
  | ({ kind: 'slot' } & EnclosingSlot);

export const scanBlockTagStack = (content: string, offset: number): BlockTagEntry[] => {
  const clampedOffset = clamp(offset, 0, content.length);
  const stack: BlockTagEntry[] = [];

  for (const match of content.matchAll(componentTagPattern())) {
    const from = match.index ?? 0;
    const to = from + match[0].length;
    if (to > clampedOffset) break;
    const [, marker, kind, name, modifier] = match;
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
