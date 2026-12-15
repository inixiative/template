/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { canNestMjml } from '@template/email/render/authoring';
import type { EmailSourceEditorHandle } from '@template/ui/lib/email/emailSourceEditorHandle';
import { enclosingMjmlTag } from '@template/ui/lib/email/enclosingMjmlTag';
import { imageBlockSnippet } from '@template/ui/lib/email/imageBlockSnippet';

export const insertImageAtCaret = async ({
  currentEditor,
  file,
  uploadImage,
}: {
  currentEditor: () => EmailSourceEditorHandle | null;
  file: File;
  uploadImage: (file: File) => Promise<{ url?: string; error?: string }>;
}): Promise<{ error?: string }> => {
  const editorAtPin = currentEditor();
  const pinned = editorAtPin?.currentSelection();
  if (!pinned) return {};
  const isCaret = pinned.from === pinned.to;
  const from = isCaret ? pinned.insertAt : pinned.from;
  const to = isCaret ? pinned.insertAt : pinned.to;
  if (!canNestMjml(enclosingMjmlTag(pinned.doc, from), 'mj-image')) {
    return { error: 'Move the caret inside a column — an image can’t sit here' };
  }

  const result = await uploadImage(file);
  if (!result.url) return { error: result.error ?? 'Image upload failed' };

  const editor = currentEditor();
  if (!editor || editor !== editorAtPin || editor.currentSelection().doc !== pinned.doc) {
    return {
      error: 'The document changed while the image uploaded — place the caret and try again',
    };
  }
  editor.replaceRange(from, to, imageBlockSnippet(result.url));
  return {};
};
