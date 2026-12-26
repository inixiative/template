/**
 * @atlas
 * @kind type, store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { Condition } from '@inixiative/json-rules';
import type {
  MeCreateEmailComponentData,
  MeCreateEmailTemplateData,
  MeCreateSegmentData,
} from '@template/sdk';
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

export type EmailTemplateEditorDraft = MeCreateEmailTemplateData['body'];
export type EmailComponentEditorDraft = MeCreateEmailComponentData['body'];
export type SegmentEditorDraft = Omit<MeCreateSegmentData['body'], 'conditions'> & {
  conditions: Condition;
};

export type EditorsNamespaces = {
  emailTemplate: EditorNamespace<EmailTemplateEditorDraft>;
  emailComponent: EditorNamespace<EmailComponentEditorDraft>;
  segment: EditorNamespace<SegmentEditorDraft>;
};

export type EditorsSlice = {
  editors: EditorsNamespaces & {
    clearAll: () => void;
  };
};
