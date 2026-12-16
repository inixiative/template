/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { expect, it } from 'bun:test';
import { makeEmailBlockEditor } from '@template/ui/lib/email/makeEmailBlockEditor';
import { sameImageBlock } from '@template/ui/lib/email/sameImageBlock';

const image = '<mj-image  alt="A" src="https://example.org/a" />';
const unknown = '<mj-raw><!-- keep  me --></mj-raw>';
const wrap = (body: string) =>
  `<mjml><mj-body><mj-section><mj-column>${body}</mj-column></mj-section></mj-body></mjml>`;

it('keeps distinct keys for identical siblings and preserves untouched bytes', () => {
  const source = wrap(image + unknown);
  const editor = makeEmailBlockEditor(source);
  const original = editor.state.blocks[0]!;
  const copy = editor.insertAfter(original, 'duplicate');
  expect(copy.mjml).toBe(wrap(image + '\n' + image + unknown));
  const [a, b] = copy.blocks;
  expect(a!.key).not.toBe(b!.key);
  const swapped = editor.swap(a!, b!);
  if (original.kind !== 'image') throw new Error('expected image');
  expect(swapped.blocks[1]).toBe(sameImageBlock(swapped.blocks, original)!);
  expect(swapped.document.groups[0]?.blocks[1]).toBe(swapped.blocks[1]);
  expect(swapped.blocks[1]!.key).toBe(original.key);
  expect(() => editor.remove(original)).toThrow();
  const removed = editor.remove(swapped.blocks[1]!);
  expect(sameImageBlock(removed.blocks, original)).toBeNull();
  expect(editor.undoRemoval()).toEqual(swapped);
  editor.remove(swapped.blocks[1]!);
  const spacer = editor.insertAfter(editor.state.blocks[0]!, 'spacer');
  expect(spacer.blocks[1]?.kind).toBe('spacer');
  expect(spacer.mjml).toContain(unknown);
  expect(editor.undoRemoval()).toBe(spacer);
  expect(removed.blocks).toHaveLength(2);
});

it('restores the whole component when its only leaf was removed', () => {
  const source =
    '<mjml><mj-body>{{#component:logo}}' +
    wrap(image).slice(15, -17) +
    '{{/component:logo}}</mj-body></mjml>';
  const editor = makeEmailBlockEditor(source);
  expect(editor.remove(editor.state.blocks[0]!).mjml).not.toContain('component:logo');
  expect(editor.undoRemoval().mjml).toEqual(source);
});
