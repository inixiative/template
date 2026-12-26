/**
 * @atlas
 * @kind type, store
 * @partOf primitive:ui
 * @uses none
 */
import type { EditorKey } from '@template/ui/store/editors/editorKey';

export type { EditorKey };

export type EditorEntry<T extends object> = {
  key: EditorKey;
  baseline: T;
  past: readonly T[];
  present: T;
  future: readonly T[];
  isDirty: boolean;
};

export type EditorUpdateOptions = {
  replace?: boolean;
};

export type EditorNamespace<T extends object> = {
  records: Readonly<Record<string, EditorEntry<T>>>;
  open: (key: EditorKey, initial: T) => void;
  update: (key: EditorKey, patch: Partial<T>, options?: EditorUpdateOptions) => void;
  undo: (key: EditorKey) => void;
  redo: (key: EditorKey) => void;
  reset: (key: EditorKey) => void;
  markSaved: (key: EditorKey, saved: T, submitted?: T) => void;
  remove: (key: EditorKey) => void;
  clear: () => void;
};

export type EmailTemplateEditorDraft = {
  subject: string;
  mjml: string;
  previewText?: string;
};

export type EditorsNamespaces = {
  emailTemplate: EditorNamespace<EmailTemplateEditorDraft>;
};

export type EditorsSlice = {
  editors: EditorsNamespaces & {
    clearAll: () => void;
    pruneOwners: (ownerIds: ReadonlySet<string>) => void;
  };
};
