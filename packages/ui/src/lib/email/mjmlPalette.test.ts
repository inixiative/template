/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it, mock } from 'bun:test';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import { mjmlPaletteGroup, mjmlShortcutsFor } from '@template/ui/lib/email/mjmlPalette';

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

describe('mjmlPalette', () => {
  it('filters MJML elements by canNestMjml for the active parent tag', () => {
    const { handleRef } = makeHandle();

    expect(mjmlPaletteGroup(handleRef, 'mj-body').items.map((item) => item.id)).toEqual([
      'mj-section',
    ]);
    expect(mjmlPaletteGroup(handleRef, 'mj-section').items.map((item) => item.id)).toEqual([
      'mj-column',
    ]);
    expect(mjmlPaletteGroup(handleRef, 'mj-column').items.map((item) => item.id)).toEqual([
      'mj-text',
      'mj-button',
      'mj-image',
      'mj-divider',
      'mj-spacer',
      'mj-social',
    ]);
  });

  it('offers inline Bold, Italic, Code, and Link inside mj-text and wires selections to the handle', () => {
    const { handleRef, insertAtSelection, wrapSelection } = makeHandle();

    const textGroup = mjmlPaletteGroup(handleRef, 'mj-text');
    expect(textGroup.items.map((item) => item.id)).toEqual([
      'html-bold',
      'html-italic',
      'html-code',
      'html-link',
    ]);

    textGroup.items[0]?.onSelect();
    textGroup.items[1]?.onSelect();
    textGroup.items[2]?.onSelect();
    textGroup.items[3]?.onSelect();
    expect(wrapSelection.mock.calls).toEqual([
      ['<strong>', '</strong>'],
      ['<em>', '</em>'],
      ['<code>', '</code>'],
      ['<a href="">', '</a>'],
    ]);

    const columnGroup = mjmlPaletteGroup(handleRef, 'mj-column');
    const textItem = columnGroup.items.find((item) => item.id === 'mj-text');
    expect(textItem).toBeDefined();
    textItem?.onSelect();
    expect(insertAtSelection.mock.calls).toEqual([['<mj-text></mj-text>', '<mj-text>'.length]]);
  });

  it('gates MJML inline shortcuts to inline text parents only', () => {
    expect(mjmlShortcutsFor('mj-text')).toEqual([
      { key: 'b', before: '<strong>', after: '</strong>' },
      { key: 'i', before: '<em>', after: '</em>' },
    ]);
    expect(mjmlShortcutsFor('mj-button')).toHaveLength(2);
    expect(mjmlShortcutsFor('mj-section')).toEqual([]);
    expect(mjmlShortcutsFor(null)).toEqual([]);
  });
});
