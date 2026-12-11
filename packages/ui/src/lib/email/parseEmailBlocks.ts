/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { ParseBlocksError } from '@template/email/errors/ParseBlocksError';
import {
  type BlockSpan,
  decodeHtmlEntities,
  parseBlockSpans,
  tagAttributeValue,
} from '@template/email/render/authoring';
import {
  type BlockSpansByStart,
  blockSpansByStart,
} from '@template/ui/lib/email/blockSpansByStart';
import type {
  EmailBlock,
  EmailBlockDocument,
  EmailBlockGroup,
  InsertPoint,
  SourceRange,
} from '@template/ui/lib/email/emailBlockTypes';
import { isEditableTextHtml } from '@template/ui/lib/email/isEditableTextHtml';
import { mjmlBodyRange } from '@template/ui/lib/email/mjmlBodyRange';
import { type MjmlChild, scanMjmlChildren } from '@template/ui/lib/email/scanMjmlChildren';

const HEADING = /^\s*<h([1-3])\b[^>]*>([\s\S]*)<\/h\1>\s*$/i;

type Placement = {
  componentSlug: string | null;
  insertAfter: InsertPoint;
  removeRange: SourceRange;
  siblingGroup: string | null;
};

type ElementChild = Extract<MjmlChild, { type: 'element' }>;

const textBlock = (
  mjml: string,
  child: ElementChild,
  base: Omit<EmailBlock, 'kind'>,
): EmailBlock => {
  const inner = mjml.slice(child.openEnd, child.closeStart);
  const heading = HEADING.exec(inner);
  const headingHtml = heading?.[2] ?? '';
  if (heading && !/<\/?h[1-6]\b/i.test(headingHtml) && isEditableTextHtml(headingHtml)) {
    const headingFrom = child.openEnd + inner.indexOf(headingHtml, inner.indexOf('>') + 1);
    return {
      ...base,
      kind: 'heading',
      html: headingHtml,
      innerRange: { from: headingFrom, to: headingFrom + headingHtml.length },
    };
  }
  if (!isEditableTextHtml(inner)) return { ...base, kind: 'custom' };
  return {
    ...base,
    kind: 'text',
    html: inner,
    innerRange: { from: child.openEnd, to: child.closeStart },
  };
};

const leafBlock = (mjml: string, child: MjmlChild, placement: Placement): EmailBlock => {
  const base = { key: '', range: { from: child.from, to: child.to }, ...placement };
  if (child.type !== 'element') return { ...base, kind: 'custom' };
  const openTag = mjml.slice(child.from, child.openEnd);
  const inner = mjml.slice(child.openEnd, child.closeStart);
  const openTagRange = { from: child.from, to: child.openEnd };

  if (child.name === 'mj-text') return textBlock(mjml, child, base);
  if (child.name === 'mj-button' && !inner.includes('<')) {
    return {
      ...base,
      kind: 'button',
      label: decodeHtmlEntities(inner.trim()),
      href: tagAttributeValue(openTag, 'href') ?? '',
      openTagRange,
      innerRange: { from: child.openEnd, to: child.closeStart },
    };
  }
  if (child.name === 'mj-image') {
    return {
      ...base,
      kind: 'image',
      openTagRange,
      src: tagAttributeValue(openTag, 'src') ?? '',
      alt: tagAttributeValue(openTag, 'alt') ?? '',
      href: tagAttributeValue(openTag, 'href') ?? '',
    };
  }
  if (child.name === 'mj-spacer') return { ...base, kind: 'spacer' };
  if (child.name === 'mj-divider') return { ...base, kind: 'divider' };
  return { ...base, kind: 'custom' };
};

const sectionBlocks = (
  mjml: string,
  spans: BlockSpansByStart,
  section: MjmlChild,
  componentSlug: string | null,
): EmailBlock[] | null => {
  if (section.type !== 'element' || section.name !== 'mj-section') return null;
  const columns = scanMjmlChildren(mjml, section.openEnd, section.closeStart, spans);
  const [column] = columns;
  if (columns.length !== 1 || column?.type !== 'element' || column.name !== 'mj-column')
    return null;
  const children = scanMjmlChildren(mjml, column.openEnd, column.closeStart, spans);
  if (!children.length) return null;
  const sectionRange = { from: section.from, to: section.to };
  return children.map((child) =>
    leafBlock(mjml, child, {
      componentSlug,
      insertAfter: { at: child.to, isSectionWrapped: false, componentSlug },
      removeRange: children.length === 1 ? sectionRange : { from: child.from, to: child.to },
      siblingGroup: `column:${column.from}`,
    }),
  );
};

const topLevelBlocks = (
  mjml: string,
  spans: BlockSpansByStart,
  child: MjmlChild,
  componentSlug: string | null,
): EmailBlock[] =>
  sectionBlocks(mjml, spans, child, componentSlug) ?? [
    leafBlock(mjml, child, {
      componentSlug,
      insertAfter: { at: child.to, isSectionWrapped: true, componentSlug },
      removeRange: { from: child.from, to: child.to },
      siblingGroup: null,
    }),
  ];

const componentBlocks = (
  mjml: string,
  spans: BlockSpansByStart,
  component: Extract<MjmlChild, { type: 'component' }>,
): EmailBlock[] => {
  const blocks = scanMjmlChildren(mjml, component.innerFrom, component.innerTo, spans).flatMap(
    (child) => topLevelBlocks(mjml, spans, child, component.slug),
  );
  const regionRange = { from: component.from, to: component.to };
  const inner = mjml.slice(component.innerFrom, component.innerTo).trim();
  return blocks.map((block) =>
    mjml.slice(block.removeRange.from, block.removeRange.to).trim() === inner
      ? { ...block, removeRange: regionRange }
      : block,
  );
};

const readBlockSpans = (mjml: string): { spans: BlockSpan[] } | { parseError: string } => {
  try {
    return { spans: parseBlockSpans(mjml) };
  } catch (error) {
    if (error instanceof ParseBlocksError) return { parseError: error.message };
    throw error;
  }
};

const groupBodyChildren = (
  mjml: string,
  spans: BlockSpansByStart,
  children: MjmlChild[],
): EmailBlockGroup[] => {
  const groups: EmailBlockGroup[] = [];
  let open: EmailBlockGroup | null = null;
  for (const [index, child] of children.entries()) {
    const isLast = index === children.length - 1;
    if (child.type === 'component') {
      open = null;
      groups.push({
        key: '',
        componentSlug: child.slug,
        blocks: componentBlocks(mjml, spans, child),
        insertAfter:
          isLast && index > 0
            ? null
            : { at: child.to, isSectionWrapped: true, componentSlug: null },
      });
      continue;
    }
    const blocks = topLevelBlocks(mjml, spans, child, null);
    if (!open) {
      open = { key: '', componentSlug: null, blocks: [], insertAfter: null };
      groups.push(open);
    }
    open.blocks.push(...blocks);
    open.insertAfter = blocks.at(-1)?.insertAfter ?? null;
  }
  return groups;
};

export const parseEmailBlocks = (mjml: string): EmailBlockDocument => {
  const body = mjmlBodyRange(mjml);
  if (!body) return { groups: [], leadingInsert: null };

  const read = readBlockSpans(mjml);
  if ('parseError' in read) return { groups: [], leadingInsert: null, parseError: read.parseError };
  const spans = blockSpansByStart(read.spans);
  const groups = groupBodyChildren(mjml, spans, scanMjmlChildren(mjml, body.from, body.to, spans));

  let ordinal = 0;
  const keyedGroups = groups.map((group, groupIndex) => ({
    ...group,
    key: `${group.componentSlug ?? 'body'}:${groupIndex}`,
    blocks: group.blocks.map((block) => {
      ordinal += 1;
      return { ...block, key: `${ordinal}:${block.kind}` };
    }),
  }));
  const leadingInsert = groups[0]?.componentSlug
    ? null
    : { at: body.from, isSectionWrapped: true, componentSlug: null };
  return { groups: keyedGroups, leadingInsert };
};
