/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
export const EDITOR_DRAFT = Symbol('editorDraft');

export type EditorKey<P extends string = string> = {
  ownerKey: string;
  id: string | typeof EDITOR_DRAFT;
  party?: P;
};

export const editorKey = ({ ownerKey, id, party }: EditorKey): string => {
  if (!ownerKey.trim()) throw new Error('EditorKey: ownerKey must be non-empty');
  if (id !== EDITOR_DRAFT && !id.trim()) {
    throw new Error('EditorKey: id must be non-empty or EDITOR_DRAFT');
  }
  if (party !== undefined && !party.trim()) throw new Error('EditorKey: party must be non-empty');
  return JSON.stringify([
    id === EDITOR_DRAFT ? 'draft' : 'record',
    ownerKey,
    id === EDITOR_DRAFT ? null : id,
    party ?? null,
  ]);
};
