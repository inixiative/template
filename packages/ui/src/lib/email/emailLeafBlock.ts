/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */

import { type MjmlTag, scanTags } from '@template/email/render/scanTags';
import { tagAttributes } from '@template/email/render/tagAttributes';
import type {
  EmailBlock,
  EmailBlockField,
  NewEmailBlockKind,
} from '@template/ui/lib/email/emailBlockTypes';
import { decode as decodeHtmlEntities } from 'he';

const attributes: Partial<Record<NewEmailBlockKind, EmailBlockField[]>> = {
  button: ['href'],
  image: ['src', 'alt', 'href'],
  spacer: ['height'],
  divider: ['border-width'],
};

export const emailLeafBlock = (
  source: string,
  open: MjmlTag,
  close: MjmlTag,
  group: number,
): EmailBlock => {
  const range = { from: open.from, to: close.to };
  const custom = { ...range, kind: 'custom' as const, label: open.name };
  const tag = source.slice(open.from, open.to);
  const inner = open.isSelfClose ? '' : source.slice(open.to, close.from);
  if (/\{\{(?:#|\/|else|datetime )/.test(source.slice(range.from, range.to))) return custom;
  if (
    /&(?:#(?:0*12[35]|x0*7[bd])|lbrace|rbrace|lcub|rcub);?/i.test(
      source.slice(range.from, range.to),
    )
  )
    return custom;
  const fields: NonNullable<EmailBlock['fields']> = {};
  let kind = open.name.slice(3);
  if (kind === 'text' || kind === 'button') {
    if (open.isSelfClose) return custom;
    const heading =
      kind === 'text' && /^(\s*<h([1-6])(?:\s[^>]*)?>)([^<]*)<\/h\2>\s*$/i.exec(inner);
    if (heading && scanTags(inner)[0]?.to !== heading[1].length) return custom;
    const value = heading ? heading[3] : inner;
    if (value === undefined || value.includes('<')) return custom;
    const from = open.to + (heading ? heading[1].length : 0);
    fields.content = { from, to: from + value.length, value: decodeHtmlEntities(value) };
    if (heading) kind = 'heading';
  } else if (inner.trim() || !['image', 'divider', 'spacer'].includes(kind)) return custom;
  const attrs = tagAttributes(tag);
  const insertion = open.to - (open.isSelfClose ? 2 : 1);
  for (const name of attributes[kind as NewEmailBlockKind] ?? []) {
    const matches = attrs.filter((a) => a.name === name);
    if (matches.length > 1) return custom;
    const attr = matches[0];
    if (!attr) {
      fields[name] = { from: insertion, to: insertion, value: '', missing: true };
      continue;
    }
    const quoted = /=(\s*)(["'])([\s\S]*)\2$/.exec(tag.slice(attr.from, attr.to));
    if (!quoted || attr.value === undefined) return custom;
    const to = open.from + attr.to - 1;
    fields[name] = {
      from: to - attr.value.length,
      to,
      value: decodeHtmlEntities(attr.value, { isAttributeValue: true }),
    };
  }
  return { ...range, kind: kind as NewEmailBlockKind, group, fields };
};
