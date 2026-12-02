/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import {
  decodeHtmlEntities,
  IF,
  parseIfBlock,
  readFieldToken,
} from '@template/email/render/authoring';
import { fieldLabel } from '@template/ui/lib/email/fieldLabel';

const isDirectiveMarkerAt = (body: string, at: number): boolean =>
  body.startsWith('{{#', at) || body.startsWith('{{/', at) || body.startsWith('{{else', at);

const flattenDirectives = (body: string): string => {
  let out = '';
  let at = 0;
  while (at < body.length) {
    if (body.startsWith(IF, at)) {
      const block = parseIfBlock(body, at);
      if (!block) break;
      out += flattenDirectives(block.branches[0]?.body ?? '');
      at = block.end;
      continue;
    }
    if (isDirectiveMarkerAt(body, at)) {
      const end = body.indexOf('}}', at);
      at = end === -1 ? body.length : end + 2;
      continue;
    }
    out += body[at];
    at += 1;
  }
  return out;
};

const replaceFieldTokensWithLabels = (source: string): string => {
  let out = '';
  let at = 0;
  while (at < source.length) {
    const token = readFieldToken(source, at);
    if (token) {
      out += fieldLabel(token.expr);
      at += token.length;
      continue;
    }
    out += source[at];
    at += 1;
  }
  return out;
};

const htmlToText = (html: string) =>
  decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

export const summarizeDirectiveContent = (body: string): string => {
  const readable = replaceFieldTokensWithLabels(flattenDirectives(body));
  const link = /<a\b[^>]*>([\s\S]*?)<\/a>/i.exec(readable);
  if (!link) return htmlToText(readable) || 'Nothing';
  const linkText = htmlToText(link[1] ?? '');
  return linkText ? `“${linkText}” link` : 'A link';
};
