/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it, mock } from 'bun:test';
import type { EmailSourceEditorHandle } from '@template/ui/lib/email/emailSourceEditorHandle';
import { insertImageAtCaret } from '@template/ui/lib/email/insertImageAtCaret';

type FakeEditor = EmailSourceEditorHandle & {
  doc: () => string;
  setSelection: (from: number, to: number) => void;
  setDocument: (doc: string) => void;
};

const makeFakeEditor = (initial: string, caret = initial.length): FakeEditor => {
  let doc = initial;
  let selection = { from: caret, to: caret };
  return {
    doc: () => doc,
    setSelection: (from, to) => {
      selection = { from, to };
    },
    setDocument: (next) => {
      doc = next;
    },
    currentSelection: () => ({ ...selection, doc, insertAt: selection.to }),
    replaceRange: (from, to, text) => {
      doc = doc.slice(0, from) + text + doc.slice(to);
    },
  };
};

const IMAGE = new File(['x'], 'hero.png', { type: 'image/png' });
const insert = (
  editor: FakeEditor | null,
  uploadImage: (file: File) => Promise<{ url?: string; error?: string }>,
) => insertImageAtCaret({ currentEditor: () => editor, file: IMAGE, uploadImage });

describe('insertImageAtCaret', () => {
  it('refuses a destination MJML would reject, before uploading anything', async () => {
    const upload = mock(async () => ({ url: 'https://cdn.test/hero.png' }));
    const initial = '<mjml><mj-body></mj-body></mjml>';
    const editor = makeFakeEditor(initial, initial.indexOf('</mj-body>'));

    const { error } = await insert(editor, upload);

    expect(error).toMatch(/caret inside a column/i);
    expect(upload).not.toHaveBeenCalled();
    expect(editor.doc()).toBe(initial);
  });

  it('inserts through the injected uploader rather than any asset store of its own', async () => {
    const upload = mock(async (_file: File) => ({ url: 'https://cdn.test/hero.png' }));
    const editor = makeFakeEditor('<mj-column></mj-column>', '<mj-column>'.length);

    const { error } = await insert(editor, upload);

    expect(error).toBeUndefined();
    expect(editor.doc()).toBe(
      '<mj-column><mj-image src="https://cdn.test/hero.png" /></mj-column>',
    );
    expect(upload).toHaveBeenCalledWith(IMAGE);
  });

  it('reports a failed upload instead of inserting an empty image tag', async () => {
    const editor = makeFakeEditor('<mj-column></mj-column>', '<mj-column>'.length);

    const { error } = await insert(editor, async () => ({ error: 'Upload failed' }));

    expect(error).toBe('Upload failed');
    expect(editor.doc()).not.toContain('mj-image');
  });

  it('lands where the caret was pinned, not where it drifted to during the upload', async () => {
    let release: (result: { url: string }) => void = () => {};
    const initial =
      '<mjml><mj-body><mj-section><mj-column></mj-column></mj-section></mj-body></mjml>';
    const editor = makeFakeEditor(initial, initial.indexOf('</mj-column>'));

    const pending = insert(
      editor,
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    editor.setSelection(initial.indexOf('</mj-body>'), initial.indexOf('</mj-body>'));
    release({ url: 'https://cdn.test/hero.png' });
    await pending;

    expect(editor.doc()).toBe(
      '<mjml><mj-body><mj-section><mj-column><mj-image src="https://cdn.test/hero.png" /></mj-column></mj-section></mj-body></mjml>',
    );
  });

  it('refuses to write into a document that changed under it', async () => {
    let release: (result: { url: string }) => void = () => {};
    const initial = '<mj-body><mj-section><mj-column>ORIGINAL</mj-column></mj-section></mj-body>';
    const editor = makeFakeEditor(initial, initial.indexOf('ORIGINAL'));

    const pending = insert(
      editor,
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const replaced =
      '<mj-body><mj-section><mj-column>SOMETHING ELSE ENTIRELY, MUCH LONGER</mj-column></mj-section></mj-body>';
    editor.setDocument(replaced);
    release({ url: 'https://cdn.test/hero.png' });

    const { error } = await pending;

    expect(error).toMatch(/document changed while the image uploaded/i);
    expect(editor.doc()).toBe(replaced);
  });

  it('does nothing when no editor is mounted', async () => {
    const upload = mock(async () => ({ url: 'https://cdn.test/hero.png' }));

    expect(await insert(null, upload)).toEqual({});
    expect(upload).not.toHaveBeenCalled();
  });
});
