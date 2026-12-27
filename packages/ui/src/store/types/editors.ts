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
  versions: readonly T[];
  index: number;
  savedIndex: number | null;
  baseline: T;
  versionStartedAt: number;
  isDirty: boolean;
};

export type EditorUpdateOptions<T extends object> = {
  /** Required on the first edit for a key so v0 (`baseline`) is recorded lazily. */
  baseline?: T;
  /** Force a new version immediately even within the coalesce window. */
  commit?: boolean;
  /** Override wall-clock timestamp (ms), primarily for deterministic tests. */
  now?: number;
};

export type EditorSliceOptions = {
  coalesceMs?: number;
  maxVersions?: number;
};

export type EditorNamespace<T extends object> = {
  records: Readonly<Record<string, EditorEntry<T>>>;
  update: (key: EditorKey, patch: Partial<T>, options?: EditorUpdateOptions<T>) => void;
  undo: (key: EditorKey) => void;
  redo: (key: EditorKey) => void;
  reset: (key: EditorKey, toIndex?: number) => void;
  markSaved: (key: EditorKey, saved: T, submitted?: T, now?: number) => void;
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
