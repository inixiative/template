/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
export const EDITOR_DRAFT = Symbol('editorDraft');

export type EditorKey = {
  ownerId: string;
  id: string | typeof EDITOR_DRAFT;
  side?: string;
};

export const editorKey = ({ ownerId, id, side }: EditorKey): string => {
  if (!ownerId.trim()) throw new Error('EditorKey: ownerId must be non-empty');
  if (id !== EDITOR_DRAFT && !id.trim()) {
    throw new Error('EditorKey: id must be non-empty or EDITOR_DRAFT');
  }
  if (side !== undefined && !side.trim()) throw new Error('EditorKey: side must be non-empty');
  return JSON.stringify([
    id === EDITOR_DRAFT ? 'draft' : 'record',
    ownerId,
    id === EDITOR_DRAFT ? null : id,
    side ?? null,
  ]);
};
