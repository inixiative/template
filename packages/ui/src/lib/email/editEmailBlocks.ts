/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import type { EmailBlockField, NewEmailBlockKind } from '@template/ui/lib/email/emailBlockTypes';
import { newEmailBlockSource } from '@template/ui/lib/email/newEmailBlockSource';
import type { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';

type Document = NonNullable<ReturnType<typeof parseEmailBlocks>>;
type Edit =
  | { type: 'add'; kind: NewEmailBlockKind }
  | { type: 'move'; target: number }
  | { type: 'remove' }
  | { type: 'field'; field: EmailBlockField; value: string };

const escapeText = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export const editEmailBlocks = (source: string, doc: Document, index: number, edit: Edit) => {
  const { blocks } = doc;
  const block = blocks[index];
  const replace = (from: number, to: number, text: string, selected = index) => ({
    mjml: source.slice(0, from) + text + source.slice(to),
    selected,
  });
  if (edit.type === 'add') {
    const next = newEmailBlockSource(edit.kind);
    const anchor = block?.fields ? block : blocks.findLast((candidate) => candidate.fields);
    const point = anchor?.to ?? doc.insertAt;
    const wrap = !anchor && doc.wrap;
    const snippet = wrap ? `<mj-section><mj-column>${next}</mj-column></mj-section>` : next;
    const line = source.slice(source.lastIndexOf('\n', point - 1) + 1, point);
    const indent = /^\s*/.exec(line)?.[0] ?? '';
    return replace(
      point,
      point,
      `\n${indent}${snippet}`,
      blocks.filter((b) => b.to <= point).length,
    );
  }
  if (!block?.fields) return null;
  if (edit.type === 'remove')
    return replace(block.from, block.to, '', Math.max(0, Math.min(index, blocks.length - 2)));
  if (edit.type === 'field') {
    const field = block.fields[edit.field];
    if (!field || field.value === edit.value) return null;
    let text = escapeText(edit.value);
    if (edit.field !== 'content') text = text.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
    if (field.missing) text = ` ${edit.field}="${text}"`;
    return replace(field.from, field.to, text);
  }
  const target = blocks[edit.target];
  if (!target || edit.target === index) return null;
  const run = blocks.slice(Math.min(index, edit.target), Math.max(index, edit.target) + 1);
  if (run.some((b) => b.group !== block.group)) return null;
  const fragments = run.map((item) => source.slice(item.from, item.to));
  const forward = index < edit.target;
  const moved = fragments.splice(forward ? 0 : run.length - 1, 1);
  fragments.splice(forward ? fragments.length : 0, 0, ...moved);
  const result = run
    .map((item, i) => source.slice(run[i - 1]?.to ?? item.from, item.from) + fragments[i])
    .join('');
  return replace(
    Math.min(target.from, block.from),
    Math.max(target.to, block.to),
    result,
    edit.target,
  );
};
