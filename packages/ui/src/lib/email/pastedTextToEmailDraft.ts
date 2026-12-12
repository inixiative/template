/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { encodeHtmlEntities, fieldTokenAt } from '@template/email/render/authoring';
import { defaultMjmlSkeleton } from '@template/ui/lib/email/defaultMjmlSkeleton';
import { imageBlockSnippet } from '@template/ui/lib/email/imageBlockSnippet';
import { mjmlWithPreviewText } from '@template/ui/lib/email/mjmlWithPreviewText';

const IMAGE = /^!\[([^\]]*)\]\((https:\/\/[^\s()"<>]+)\)$/i;

export const pastedTextToEmailDraft = (
  text: string,
  fields: ReadonlySet<string>,
  existingSubject = '',
) => {
  const lines = text.trim().replaceAll(/\r\n?/g, '\n').split('\n');
  const unknownFields = new Set<string>();
  const checkFields = (value: string) => {
    let out = '';
    for (let at = 0; at < value.length; ) {
      const token = fieldTokenAt(value, at);
      if (
        token &&
        fields.has(token.expr) &&
        value[at - 1] !== '{' &&
        value[at + token.length] !== '}'
      ) {
        out += value.slice(at, at + token.length);
        at += token.length;
        continue;
      }
      if (token) unknownFields.add(value.slice(at, at + token.length));
      const char = value[at++];
      if (char !== '{' && char !== '}') out += char;
    }
    return out;
  };
  const header = (pattern: RegExp) => {
    const match = pattern.exec(lines[0] ?? '');
    if (!match) return '';
    lines.shift();
    while (lines.length && !lines[0]?.trim()) lines.shift();
    return match[1]?.trim() ?? '';
  };
  const subject = header(/^subject(?: line)?:\s*(.*)$/i);
  const preview = header(/^preview(?: text)?:\s*(.*)$/i);
  const blocks = lines
    .join('\n')
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((paragraph) => {
      const image = IMAGE.exec(paragraph);
      if (image && URL.canParse(image[2]!) && !/[{}]/.test(paragraph)) {
        return imageBlockSnippet(image[2]!, image[1]);
      }
      return (
        '<mj-text>' +
        encodeHtmlEntities(checkFields(paragraph)).replaceAll('\n', '<br />') +
        '</mj-text>'
      );
    });
  const body = defaultMjmlSkeleton(blocks.join('\n'));
  return {
    subject: existingSubject || checkFields(subject),
    mjml: mjmlWithPreviewText(body, checkFields(preview)),
    unknownFields: [...unknownFields],
  };
};
