/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
export const EDITOR_DRAFT = Symbol('editorDraft');

export type EditorKey<P extends string = string> = {
  ownerId: string;
  id: string | typeof EDITOR_DRAFT;
  party?: P;
};

export const editorKey = ({ ownerId, id, party }: EditorKey): string => {
  if (!ownerId.trim()) throw new Error('EditorKey: ownerId must be non-empty');
  if (id !== EDITOR_DRAFT && !id.trim()) {
    throw new Error('EditorKey: id must be non-empty or EDITOR_DRAFT');
  }
  if (party !== undefined && !party.trim()) throw new Error('EditorKey: party must be non-empty');
  return JSON.stringify([
    id === EDITOR_DRAFT ? 'draft' : 'record',
    ownerId,
    id === EDITOR_DRAFT ? null : id,
    party ?? null,
  ]);
};
