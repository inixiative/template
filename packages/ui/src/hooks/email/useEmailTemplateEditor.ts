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

// why: textarea selection offsets count CRLF as a single newline
const editorFields = ({ subject, mjml }: EmailTemplateFields) => ({
  subject,
  mjml: mjml.replace(/\r\n?/g, '\n'),
});

export const useEmailTemplateEditor = ({ template, drafts, save }: EmailTemplateEditorProps) => {
  const { id } = template;
  const entry = useStore(drafts.store, (state) => state.get(id));
  const saved = editorFields(template);
  return {
    value: { ...saved, ...entry?.edits },
    dirty: Boolean(entry),
    pending: Boolean(entry?.pending),
    failed: Boolean(entry?.failed),
    change: (patch: Partial<EmailTemplateFields>) => drafts.change(id, saved, patch),
    clear: () => drafts.clear(id),
    submit: () =>
      drafts.submit(id, saved, async (changes) => editorFields(await save(id, changes))),
  };
};
