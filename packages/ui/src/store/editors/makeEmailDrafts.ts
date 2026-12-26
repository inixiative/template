/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import type { EmailTemplateFields } from '@template/ui/hooks/email/useEmailTemplateEditor';
import { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';
import { createStore } from 'zustand/vanilla';

type Step = {
  field: keyof EmailTemplateFields;
  before: string;
  after: string;
  group?: object;
  from?: number;
  to?: number;
};
type View = {
  mode?: string;
  error?: string;
  selected?: number;
  undo?: Step[];
  redo?: Step[];
};

export const makeEmailDrafts = () => {
  const drafts = makeEditorDrafts<EmailTemplateFields>();
  const views = createStore<ReadonlyMap<string, View>>(() => new Map());
  const update = (id: string, patch: View) => {
    const next = new Map(views.getState());
    next.set(id, { ...next.get(id), ...patch });
    views.setState(next, true);
  };
  const reset = () => {
    views.setState(new Map(), true);
    drafts.reset();
  };
  return { ...drafts, views, update, reset };
};
