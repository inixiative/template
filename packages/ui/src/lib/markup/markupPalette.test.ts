/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, it, mock } from 'bun:test';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import { MarkupFormat } from '@template/ui/lib/markup/markupFormat';
import { markupPaletteGroup } from '@template/ui/lib/markup/markupPalette';
import { markupShortcutsFor } from '@template/ui/lib/markup/markupShortcuts';

const makeHandle = () => {
  const insertAtSelection = mock((_text: string, _caretOffset?: number) => {});
  const wrapSelection = mock((_before: string, _after: string) => {});
  const handle: MarkupEditorHandle = {
    currentSelection: () => ({ from: 0, to: 0, value: '' }),
    replaceRange: () => {},
    insertAtSelection,
    wrapSelection,
    focus: () => {},
  };
  return { handleRef: { current: handle }, insertAtSelection, wrapSelection };
};

describe('markupPalette', () => {
  it('maps each MarkupFormat enum value to its default inline keyboard shortcuts', () => {
    expect(markupShortcutsFor(MarkupFormat.html)).toEqual([
      { key: 'b', before: '<strong>', after: '</strong>' },
      { key: 'i', before: '<em>', after: '</em>' },
    ]);
    expect(markupShortcutsFor(MarkupFormat.markdown)).toEqual([
      { key: 'b', before: '**', after: '**' },
      { key: 'i', before: '*', after: '*' },
    ]);
    expect(markupShortcutsFor(MarkupFormat.mjml)).toEqual([]);
    expect(markupShortcutsFor(MarkupFormat.plainText)).toEqual([]);
  });

  it('builds the HTML palette group and wires inline and block actions to the handle', () => {
    const { handleRef, insertAtSelection, wrapSelection } = makeHandle();
    const group = markupPaletteGroup(MarkupFormat.html, handleRef);

    expect(group.id).toBe(MarkupFormat.html);
    expect(group.items.map((item) => item.id)).toEqual([
      'html-bold',
      'html-italic',
      'html-code',
      'html-link',
      'html-paragraph',
      'html-heading',
      'html-list',
      'html-divider',
    ]);

    group.items.find((item) => item.id === 'html-bold')?.onSelect();
    group.items.find((item) => item.id === 'html-code')?.onSelect();
    group.items.find((item) => item.id === 'html-paragraph')?.onSelect();
    group.items.find((item) => item.id === 'html-list')?.onSelect();

    expect(wrapSelection.mock.calls).toEqual([
      ['<strong>', '</strong>'],
      ['<code>', '</code>'],
    ]);
    expect(insertAtSelection.mock.calls).toEqual([
      ['<p></p>', '<p>'.length],
      ['<ul>\n  <li></li>\n</ul>', '<ul>\n  <li>'.length],
    ]);
  });

  it('builds the Markdown palette group and wires inline and block actions to the handle', () => {
    const { handleRef, insertAtSelection, wrapSelection } = makeHandle();
    const group = markupPaletteGroup(MarkupFormat.markdown, handleRef);

    expect(group.id).toBe(MarkupFormat.markdown);
    expect(group.items.map((item) => item.id)).toEqual([
      'markdown-bold',
      'markdown-italic',
      'markdown-code',
      'markdown-link',
      'markdown-heading',
      'markdown-list',
      'markdown-quote',
      'markdown-divider',
    ]);

    group.items.find((item) => item.id === 'markdown-bold')?.onSelect();
    group.items.find((item) => item.id === 'markdown-link')?.onSelect();
    group.items.find((item) => item.id === 'markdown-heading')?.onSelect();
    group.items.find((item) => item.id === 'markdown-divider')?.onSelect();

    expect(wrapSelection.mock.calls).toEqual([
      ['**', '**'],
      ['[', '](https://)'],
    ]);
    expect(insertAtSelection.mock.calls).toEqual([
      ['## ', undefined],
      ['\n---\n', undefined],
    ]);
  });

  it('propagates disabled and returns an empty palette group for plainText', () => {
    const { handleRef } = makeHandle();

    expect(
      markupPaletteGroup(MarkupFormat.html, handleRef, { disabled: true }).items.every(
        (item) => item.disabled,
      ),
    ).toBe(true);
    expect(markupPaletteGroup(MarkupFormat.plainText, handleRef)).toEqual({
      id: MarkupFormat.plainText,
      label: 'Plain text',
      items: [],
    });
  });
});
