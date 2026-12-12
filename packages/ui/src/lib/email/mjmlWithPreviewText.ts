/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  EACH,
  encodeHtmlEntities,
  IF,
  parseEachBlock,
  parseIfBlock,
} from '@template/email/render/authoring';
import { mapEmailTextRuns } from '@template/ui/lib/email/mapEmailTextRuns';
import { scanMjmlChildren } from '@template/ui/lib/email/scanMjmlChildren';
import { spliceSourceRange } from '@template/ui/lib/email/spliceSourceRange';

const escapeMarkerMarkup = (marker: string) =>
  marker.replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');

const escapeBodyMarkup = (body: string): string =>
  mapEmailTextRuns(
    body,
    (run) => run.replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
    escapeDirectiveMarkup,
  );

const escapeDirectiveMarkup = (source: string): string => {
  if (source.startsWith(IF)) {
    const block = parseIfBlock(source, 0);
    if (!block) return source;
    let out = '';
    let at = 0;
    for (const branch of block.branches) {
      out += escapeMarkerMarkup(source.slice(at, branch.bodyStart)) + escapeBodyMarkup(branch.body);
      at = branch.bodyStart + branch.body.length;
    }
    return out + escapeMarkerMarkup(source.slice(at));
  }
  if (!source.startsWith(EACH)) return source;
  const block = parseEachBlock(source, 0);
  if (!block) return source;
  const bodyEnd = block.bodyStart + block.body.length;
  return (
    escapeMarkerMarkup(source.slice(0, block.bodyStart)) +
    escapeBodyMarkup(block.body) +
    escapeMarkerMarkup(source.slice(bodyEnd))
  );
};

const encodePreviewText = (text: string) =>
  mapEmailTextRuns(text, encodeHtmlEntities, escapeDirectiveMarkup);

const findElement = (mjml: string, name: string, from: number, to: number) => {
  const child = scanMjmlChildren(mjml, from, to, {}).find(
    (candidate) => candidate.type === 'element' && candidate.name === name,
  );
  return child?.type === 'element' ? child : undefined;
};

export const mjmlWithPreviewText = (mjml: string, text: string): string => {
  const root = findElement(mjml, 'mjml', 0, mjml.length);
  const head = root && findElement(mjml, 'mj-head', root.openEnd, root.closeStart);
  const preview = head && findElement(mjml, 'mj-preview', head.openEnd, head.closeStart);
  if (preview && !text) return spliceSourceRange(mjml, { from: preview.from, to: preview.to }, '');
  const empty = preview ?? head;
  if (text && empty && empty.openEnd === empty.to) {
    const start = mjml.slice(empty.from, empty.openEnd).replace(/\s*\/>$/, '>');
    const encoded = encodePreviewText(text);
    const content = preview ? encoded : `<mj-preview>${encoded}</mj-preview>`;
    return spliceSourceRange(mjml, empty, `${start}${content}</${empty.name}>`);
  }
  if (preview) {
    return spliceSourceRange(
      mjml,
      { from: preview.openEnd, to: preview.closeStart },
      encodePreviewText(text),
    );
  }
  if (!text) return mjml;
  const element = `<mj-preview>${encodePreviewText(text)}</mj-preview>`;
  if (head) return spliceSourceRange(mjml, { from: head.openEnd, to: head.openEnd }, element);
  if (!root) return mjml;
  return spliceSourceRange(
    mjml,
    { from: root.openEnd, to: root.openEnd },
    `<mj-head>${element}</mj-head>`,
  );
};
