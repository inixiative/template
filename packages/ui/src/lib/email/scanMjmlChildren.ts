/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import {
  EACH,
  IF,
  parseEachBlock,
  parseIfBlock,
  scanTags,
  VOID_TAGS,
} from '@template/email/render/authoring';
import type { BlockSpansByStart } from '@template/ui/lib/email/blockSpansByStart';

export type MjmlChild =
  | { type: 'element'; name: string; from: number; to: number; openEnd: number; closeStart: number }
  | {
      type: 'component';
      slug: string;
      from: number;
      to: number;
      innerFrom: number;
      innerTo: number;
    }
  | { type: 'directive'; from: number; to: number; isUnparsed?: boolean }
  | { type: 'text'; from: number; to: number };

const findElementClose = (source: string, name: string, from: number, limit: number) => {
  let depth = 1;
  for (const tag of scanTags(source.slice(from, limit))) {
    if (tag.name !== name || tag.to === -1) continue;
    if (tag.isClose) depth -= 1;
    else if (!tag.isSelfClose) depth += 1;
    if (depth === 0) return { closeStart: from + tag.from, to: from + tag.to };
  }
  return null;
};

const readElement = (source: string, at: number, limit: number): MjmlChild | null => {
  const [open] = scanTags(source.slice(at, limit));
  if (open?.from !== 0 || open.isClose || open.to === -1) return null;
  const openEnd = at + open.to;
  if (open.isSelfClose || VOID_TAGS.has(open.name)) {
    return {
      type: 'element',
      name: open.name,
      from: at,
      to: openEnd,
      openEnd,
      closeStart: openEnd,
    };
  }
  const close = findElementClose(source, open.name, openEnd, limit);
  if (!close) return null;
  return {
    type: 'element',
    name: open.name,
    from: at,
    to: close.to,
    openEnd,
    closeStart: close.closeStart,
  };
};

const readDirectiveEnd = (source: string, at: number, limit: number): number | null => {
  if (source.startsWith(IF, at)) return parseIfBlock(source.slice(0, limit), at)?.end ?? null;
  if (source.startsWith(EACH, at)) return parseEachBlock(source.slice(0, limit), at)?.end ?? null;
  return null;
};

const nextBoundary = (source: string, from: number, limit: number) => {
  const candidates = [source.indexOf('<', from + 1), source.indexOf('{{', from + 1)].filter(
    (index) => index !== -1 && index < limit,
  );
  return candidates.length ? Math.min(...candidates) : limit;
};

export const scanMjmlChildren = (
  source: string,
  from: number,
  limit: number,
  spans: BlockSpansByStart,
): MjmlChild[] => {
  const children: MjmlChild[] = [];
  let at = from;
  while (at < limit) {
    if (/\s/.test(source[at] ?? '')) {
      at += 1;
      continue;
    }
    const span = spans[at];
    if (span && span.to <= limit) {
      children.push(
        span.kind === 'component'
          ? {
              type: 'component',
              slug: span.name,
              from: at,
              to: span.to,
              innerFrom: span.innerFrom,
              innerTo: span.innerTo,
            }
          : { type: 'directive', from: at, to: span.to },
      );
      at = span.to;
      continue;
    }
    if (source.startsWith('{{#', at)) {
      const end = readDirectiveEnd(source, at, limit);
      const to = end ?? nextBoundary(source, at, limit);
      children.push({
        type: 'directive',
        from: at,
        to,
        ...(end === null ? { isUnparsed: true } : {}),
      });
      at = to;
      continue;
    }
    if (source.startsWith('<!--', at)) {
      const end = source.indexOf('-->', at);
      const to = end === -1 || end + 3 > limit ? limit : end + 3;
      children.push({ type: 'text', from: at, to });
      at = to;
      continue;
    }
    const element =
      source[at] === '<' && /[a-zA-Z]/.test(source[at + 1] ?? '')
        ? readElement(source, at, limit)
        : null;
    if (element) {
      children.push(element);
      at = element.to;
      continue;
    }
    const to = nextBoundary(source, at, limit);
    children.push({ type: 'text', from: at, to });
    at = to;
  }
  return children;
};
