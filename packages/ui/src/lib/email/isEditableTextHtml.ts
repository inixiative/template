/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { scanTags, type TagAttribute, tagAttributes } from '@template/email/render/authoring';
import { emailDirectiveEnd } from '@template/ui/lib/email/emailDirectiveEnd';
import { EMAIL_EDITOR_PARAGRAPH_STYLE } from '@template/ui/lib/email/emailEditorParagraphStyle';

const EDITABLE_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'a']);

const TAG_HEAD = /^<[a-zA-Z0-9]+/;

const hasOnlyEditorAttributes = (openTag: string, name: string): boolean => {
  const head = TAG_HEAD.exec(openTag);
  if (!head) return false;
  const attributes = tagAttributes(openTag);
  const end = attributes.at(-1)?.to ?? head[0].length;
  if (!/^\s*\/?>$/.test(openTag.slice(end))) return false;
  const isWrittenAsTheEditorWritesIt = (attribute: TagAttribute) =>
    openTag.slice(attribute.from, attribute.to).trimStart() ===
    `${attribute.name}="${attribute.value}"`;
  if (!attributes.every(isWrittenAsTheEditorWritesIt)) return false;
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
