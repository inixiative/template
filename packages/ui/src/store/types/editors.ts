/**
 * @atlas
 * @kind type, store
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { EditorKey } from '@template/ui/store/editors/editorKey';
import type {
  EditorDraftOf,
  EditorKeyOf,
  EditorName,
  EditorPartyOf,
} from '@template/ui/store/editors/registry';

export type {
  EditorEntitlementInput,
  EmailComponentEditorDraft,
  EmailTemplateEditorDraft,
  InquiryEditorDraft,
  InquiryResolutionEditorDraft,
  IntegrationEditorDraft,
  IntegrationResourceEditorDraft,
  ProjectEditorDraft,
  ProjectIntegrationEditorDraft,
  ProjectIntegrationResourceEditorDraft,
  SegmentEditorDraft,
  TokenEditorDraft,
} from '@template/ui/store/editors/registry';
export type { EditorKey, EditorKeyOf, EditorName };

export type EditorEntry<T extends object, P extends string = string> = {
  key: EditorKey<P>;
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
  secretFields?: readonly string[];
};

export type EditorNamespace<T extends object, P extends string = string> = {
  records: Readonly<Record<string, EditorEntry<T, P>>>;
  update: (key: EditorKey<P>, patch: Partial<T>, options?: EditorUpdateOptions<T>) => void;
  undo: (key: EditorKey<P>) => void;
  redo: (key: EditorKey<P>) => void;
  reset: (key: EditorKey<P>, toIndex?: number) => void;
  markSaved: (key: EditorKey<P>, saved: T, submitted?: T, now?: number) => void;
  remove: (key: EditorKey<P>) => void;
  clear: () => void;
};

export type EditorsNamespaces = {
  [K in EditorName]: EditorNamespace<EditorDraftOf<K>, EditorPartyOf<K>>;
};

export type EditorsSlice = {
  editors: EditorsNamespaces & {
    clearAll: () => void;
  };
};
