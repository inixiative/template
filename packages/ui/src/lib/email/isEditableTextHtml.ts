/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { scanTags } from '@template/email/render/authoring';
import { emailDirectiveEnd } from '@template/ui/lib/email/emailDirectiveEnd';
import { EMAIL_EDITOR_PARAGRAPH_STYLE } from '@template/ui/lib/email/emailEditorParagraphStyle';

const EDITABLE_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'a']);

const QUOTED_ATTRIBUTE = /\s([a-zA-Z-:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

const hasOnlyEditorAttributes = (openTag: string, name: string): boolean => {
  const attributes = [...openTag.matchAll(QUOTED_ATTRIBUTE)].map((match) => ({
    name: (match[1] ?? '').toLowerCase(),
    value: match[2] ?? match[3] ?? '',
  }));
  if (!/^<[a-zA-Z0-9]+\s*\/?>$/.test(openTag.replace(QUOTED_ATTRIBUTE, ''))) return false;
  if (name === 'a') return attributes.every((attribute) => attribute.name === 'href');
  if (name === 'p') {
    return attributes.every(
      (attribute) => attribute.name === 'style' && attribute.value === EMAIL_EDITOR_PARAGRAPH_STYLE,
    );
  }
  return attributes.length === 0;
};

export const isEditableTextHtml = (inner: string): boolean => {
  let at = 0;
  while (at < inner.length) {
    if (inner.startsWith('{{#', at)) {
      const end = emailDirectiveEnd(inner, at);
      if (end === null) return false;
      at = end;
      continue;
    }
    const [tag] = inner[at] === '<' ? scanTags(inner.slice(at)) : [];
    if (tag?.from !== 0) {
      at += 1;
      continue;
    }
    const name = tag.name.toLowerCase();
    if (tag.to === -1 || !EDITABLE_TAGS.has(name)) return false;
    if (!tag.isClose && !hasOnlyEditorAttributes(inner.slice(at, at + tag.to), name)) return false;
    at += tag.to;
  }
  return true;
};
