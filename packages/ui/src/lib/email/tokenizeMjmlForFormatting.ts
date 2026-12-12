/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import {
  componentTagPattern,
  EACH,
  ELSE,
  ELSE_IF,
  END,
  END_EACH,
  IF,
  markerEnd,
  scanTags,
  VOID_TAGS,
} from '@template/email/render/authoring';

export type MjmlFormattingToken =
  | { kind: 'open'; text: string; name: string }
  | { kind: 'close'; text: string; name: string }
  | { kind: 'selfClose'; text: string; name: string }
  | { kind: 'text'; text: string }
  | { kind: 'blockOpen'; text: string }
  | { kind: 'blockClose'; text: string }
  | { kind: 'blockElse'; text: string }
  | { kind: 'verbatim'; text: string };

type MarkerTokenKind = 'blockOpen' | 'blockClose' | 'blockElse';

type Span = [number, number];

const VERBATIM_ELEMENTS = new Set([
  'mj-raw',
  'mj-text',
  'mj-button',
  'mj-title',
  'mj-preview',
  'mj-style',
  'mj-table',
  'mj-social-element',
  'mj-navbar-link',
  'mj-accordion-title',
  'mj-accordion-text',
]);

const BLOCK_MARKERS: readonly [string, MarkerTokenKind][] = [
  [ELSE_IF, 'blockElse'],
  [IF, 'blockOpen'],
  [EACH, 'blockOpen'],
];

const BLOCK_LITERALS: readonly [string, MarkerTokenKind][] = [
  [ELSE, 'blockElse'],
  [END, 'blockClose'],
  [END_EACH, 'blockClose'],
];

const componentSpans = (source: string): Span[] => {
  const spans: Span[] = [];
  const stack: Array<{ slug: string; from: number }> = [];

  for (const match of source.matchAll(componentTagPattern())) {
    const [, marker, kind, slug] = match;
    if (kind !== 'component') continue;
    if (marker === '#') {
      stack.push({ slug: slug ?? '', from: match.index });
      continue;
    }
    const openIndex = stack.findLastIndex((entry) => entry.slug === slug);
    if (openIndex === -1) continue;
    const [opened] = stack.splice(openIndex);
    if (opened && stack.length === 0) spans.push([opened.from, match.index + match[0].length]);
  }

  return spans;
};

const verbatimElementSpans = (source: string): Span[] => {
  const spans: Span[] = [];
  const tags = scanTags(source);

  for (let i = 0; i < tags.length; i++) {
    const open = tags[i];
    if (!open || open.isClose || open.isSelfClose || open.to === -1) continue;
    if (!VERBATIM_ELEMENTS.has(open.name) || VOID_TAGS.has(open.name)) continue;

    let depth = 1;
    for (let j = i + 1; j < tags.length; j++) {
      const tag = tags[j];
      if (!tag || tag.name !== open.name || tag.to === -1) continue;
      if (tag.isClose) depth -= 1;
      else if (!tag.isSelfClose) depth += 1;
      if (depth === 0) {
        spans.push([open.from, tag.to]);
        i = j;
        break;
      }
    }
  }

  return spans;
};

const protectedSpans = (source: string): Span[] => {
  const candidates = [...componentSpans(source), ...verbatimElementSpans(source)].sort(
    (a, b) => a[0] - b[0] || b[1] - a[1],
  );

  const spans: Span[] = [];
  for (const span of candidates) {
    const last = spans.at(-1);
    if (last && span[0] >= last[0] && span[1] <= last[1]) continue;
    spans.push(span);
  }
  return spans;
};

const nextMarkerToken = (
  text: string,
  cursor: number,
): { at: number; token: MjmlFormattingToken } | null => {
  let found: { at: number; token: MjmlFormattingToken } | null = null;

  for (const [marker, kind] of BLOCK_MARKERS) {
    const index = text.indexOf(marker, cursor);
    if (index === -1 || (found && index >= found.at)) continue;
    const end = markerEnd(text, index);
    if (end === -1) continue;
    found = { at: index, token: { kind, text: text.slice(index, end) } };
  }
  for (const [literal, kind] of BLOCK_LITERALS) {
    const index = text.indexOf(literal, cursor);
    if (index === -1 || (found && index >= found.at)) continue;
    found = { at: index, token: { kind, text: literal } };
  }

  return found;
};

const tokenizeText = (text: string): MjmlFormattingToken[] => {
  const tokens: MjmlFormattingToken[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const next = nextMarkerToken(text, cursor);
    if (!next) break;
    if (next.at > cursor) tokens.push({ kind: 'text', text: text.slice(cursor, next.at) });
    tokens.push(next.token);
    cursor = next.at + next.token.text.length;
  }

  if (cursor < text.length) tokens.push({ kind: 'text', text: text.slice(cursor) });
  return tokens;
};

const tagTokenKind = (isClose: boolean, isSelfClose: boolean) => {
  if (isClose) return 'close';
  return isSelfClose ? 'selfClose' : 'open';
};

const tokenizeSegment = (segment: string): MjmlFormattingToken[] => {
  const tokens: MjmlFormattingToken[] = [];
  let cursor = 0;

  for (const tag of scanTags(segment)) {
    if (tag.from > cursor) tokens.push(...tokenizeText(segment.slice(cursor, tag.from)));
    if (tag.to === -1) {
      tokens.push({ kind: 'text', text: segment.slice(tag.from) });
      return tokens;
    }
    const isSelfClose = tag.isSelfClose || VOID_TAGS.has(tag.name);
    tokens.push({
      kind: tagTokenKind(tag.isClose, isSelfClose),
      text: segment.slice(tag.from, tag.to),
      name: tag.name,
    });
    cursor = tag.to;
  }
  if (cursor < segment.length) tokens.push(...tokenizeText(segment.slice(cursor)));
  return tokens;
};

export const tokenizeMjmlForFormatting = (source: string): MjmlFormattingToken[] => {
  const tokens: MjmlFormattingToken[] = [];
  let cursor = 0;

  for (const [from, to] of protectedSpans(source)) {
    if (from > cursor) tokens.push(...tokenizeSegment(source.slice(cursor, from)));
    tokens.push({ kind: 'verbatim', text: source.slice(from, to) });
    cursor = to;
  }
  if (cursor < source.length) tokens.push(...tokenizeSegment(source.slice(cursor)));
  return tokens;
};
