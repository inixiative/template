/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, it, mock } from 'bun:test';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import { MarkupFormat } from '@template/ui/lib/markup/markupFormat';
import { markupPaletteAt, markupPaletteGroup } from '@template/ui/lib/markup/markupPalette';

const makeHandle = () => {
  const insertAtSelection = mock((_text: string, _caretOffset?: number) => {});
  const wrapSelection = mock((_before: string, _after: string, _placeholder?: string) => {});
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
  it('builds the HTML palette group without selection and wires inline and block actions', () => {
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
      ['<strong>', '</strong>', undefined],
      ['<code>', '</code>', undefined],
    ]);
    expect(insertAtSelection.mock.calls).toEqual([
      ['<p></p>', '<p>'.length],
      ['<ul>\n  <li></li>\n</ul>', '<ul>\n  <li>'.length],
    ]);
  });

  it('builds the Markdown palette group and wires inline and block actions', () => {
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
      ['**', '**', undefined],
      ['[', '](https://)', undefined],
    ]);
    expect(insertAtSelection.mock.calls).toEqual([
      ['## ', undefined],
      ['\n---\n', undefined],
    ]);
  });

  it('routes MarkupFormat.mjml through the same markupPaletteGroup API using caret selection', () => {
    const { handleRef, insertAtSelection, wrapSelection } = makeHandle();

    const textValue = '<mj-text>Hi</mj-text>';
    const textGroup = markupPaletteGroup(MarkupFormat.mjml, handleRef, {
      from: '<mj-text>'.length,
      to: '<mj-text>'.length,
      value: textValue,
    });
    expect(textGroup.id).toBe(MarkupFormat.mjml);
    expect(textGroup.items.map((item) => item.id)).toEqual([
      'html-bold',
      'html-italic',
      'html-code',
      'html-link',
    ]);
    textGroup.items[0]?.onSelect();
    expect(wrapSelection.mock.calls).toEqual([['<strong>', '</strong>', undefined]]);

    const columnValue = '<mj-column></mj-column>';
    const columnGroup = markupPaletteGroup(MarkupFormat.mjml, handleRef, {
      from: '<mj-column>'.length,
      to: '<mj-column>'.length,
      value: columnValue,
    });
    columnGroup.items.find((item) => item.id === 'mj-text')?.onSelect();
    expect(insertAtSelection.mock.calls).toEqual([['<mj-text></mj-text>', '<mj-text>'.length]]);
  });

  it('returns an empty palette group for plainText', () => {
    const { handleRef } = makeHandle();
    expect(markupPaletteAt(MarkupFormat.plainText)).toEqual({
      label: 'Plain text',
      inlineMarks: [],
      blockElements: [],
    });
    expect(markupPaletteGroup(MarkupFormat.plainText, handleRef)).toEqual({
      id: MarkupFormat.plainText,
      label: 'Plain text',
      items: [],
    });
  });
});
