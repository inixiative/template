/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { EmailTemplateReadResponse } from '@template/sdk';
import type { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';
import { useStore } from 'zustand';

type EmailTemplate = EmailTemplateReadResponse['data'];
export type EmailTemplateFields = Pick<EmailTemplate, 'subject' | 'mjml'>;
export type EmailTemplateEditorProps = {
  template: Pick<EmailTemplate, 'id' | 'name'> & EmailTemplateFields;
  drafts: ReturnType<typeof makeEditorDrafts<EmailTemplateFields>>;
  save: (id: string, changes: Partial<EmailTemplateFields>) => Promise<EmailTemplateFields>;
};

export const useEmailTemplateEditor = ({ template, drafts, save }: EmailTemplateEditorProps) => {
  const { id, subject, mjml } = template;
  const entry = useStore(drafts.store, (state) => state.get(id));
  const saved = { subject, mjml };
  return {
    value: { ...saved, ...entry?.edits },
    dirty: Boolean(entry),
    pending: Boolean(entry?.pending),
    failed: Boolean(entry?.failed),
    change: (patch: Partial<EmailTemplateFields>) => drafts.change(id, saved, patch),
    clear: () => drafts.clear(id),
    submit: () => drafts.submit(id, saved, (changes) => save(id, changes)),
  };
};
