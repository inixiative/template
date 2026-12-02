/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses feature:email
 */
import { describe, expect, it } from 'bun:test';
import type { EditorInlineNode } from '@template/ui/lib/email/emailEditorDocumentTypes';
import { fieldInsertContent } from '@template/ui/lib/email/fieldInsertContent';

type Edge = { isText: boolean; text?: string } | null;
const text = (value: string): Edge => (value ? { isText: true, text: value } : null);
const CHIP: Edge = { isText: false };
const at = (before: Edge, after: Edge) => ({
  selection: { to: 1, $to: { nodeBefore: before, nodeAfter: after } },
});

const FIELD: EditorInlineNode = {
  type: 'emailField',
  attrs: { expr: 'sender.name', fallback: null },
};
const SPACE: EditorInlineNode = { type: 'text', text: ' ' };

describe('fieldInsertContent', () => {
  it('puts a space between the field and a word or another field it would touch', () => {
    expect(fieldInsertContent(at(null, text('New heading')), 'sender.name')).toEqual([
      FIELD,
      SPACE,
    ]);
    expect(fieldInsertContent(at(text('New heading'), null), 'sender.name')).toEqual([
      SPACE,
      FIELD,
      SPACE,
    ]);
    expect(fieldInsertContent(at(text('New'), text('Heading')), 'sender.name')).toEqual([
      SPACE,
      FIELD,
      SPACE,
    ]);
    expect(fieldInsertContent(at(CHIP, null), 'sender.name')).toEqual([SPACE, FIELD, SPACE]);
    expect(fieldInsertContent(at(text('Café'), text('é')), 'sender.name')).toEqual([
      SPACE,
      FIELD,
      SPACE,
    ]);
  });

  it('leaves a space ready to type after a field at the end, but not before punctuation or an existing space', () => {
    expect(fieldInsertContent(at(null, null), 'sender.name')).toEqual([FIELD, SPACE]);
    expect(fieldInsertContent(at(text('New '), text(' heading')), 'sender.name')).toEqual([FIELD]);
    expect(fieldInsertContent(at(text('Welcome,'), text('!')), 'sender.name')).toEqual([
      SPACE,
      FIELD,
    ]);
  });
});
