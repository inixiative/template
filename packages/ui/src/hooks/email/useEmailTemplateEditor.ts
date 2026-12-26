/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { EmailTemplateReadResponse } from '@template/sdk';
import { describeError } from '@template/ui/lib/describeError';
import type { makeEmailDrafts } from '@template/ui/store/editors/makeEmailDrafts';
import { useStore } from 'zustand';

type EmailTemplate = EmailTemplateReadResponse['data'];
export type EmailTemplateFields = Pick<EmailTemplate, 'subject' | 'mjml'>;
export type EmailTemplateEditorProps = {
  template: Pick<EmailTemplate, 'id' | 'name'> & EmailTemplateFields;
  drafts: ReturnType<typeof makeEmailDrafts>;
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
  const value = { ...saved, ...entry?.edits };
  const view = useStore(drafts.views, (state) => state.get(id));
  const undo = view?.undo ?? [];
  const redo = view?.redo ?? [];
  const previous = undo.at(-1);
  const next = redo.at(-1);
  const change = (
    patch: Partial<EmailTemplateFields>,
    group?: object,
    selected = view?.selected,
  ) => {
    const field = patch.mjml !== undefined ? 'mjml' : 'subject';
    const after = patch[field];
    const before = value[field];
    if (after === undefined || before === after) return;
    const merge =
      group && previous?.group === group && previous.field === field && previous.after === before;
    const steps = merge ? undo.slice(0, -1) : [...undo];
    const original = merge ? previous.before : before;
    if (original !== after)
      steps.push({
        field,
        before: original,
        after,
        group,
        from: merge ? previous.from : view?.selected,
        to: selected,
      });
    drafts.update(id, { undo: steps, redo: [], selected });
    drafts.change(id, saved, patch);
  };
  return {
    value,
    change,
    mode: view?.mode,
    selected: view?.selected,
    select: (selected: number) => drafts.update(id, { selected }),
    switchMode: (mode: string) => drafts.update(id, { mode }),
    dirty: Boolean(entry),
    pending: Boolean(entry?.pending),
    error: entry?.failed ? view?.error : undefined,
    failed: Boolean(entry?.failed),
    undo:
      previous && previous.after === value[previous.field]
        ? () => {
            drafts.update(id, {
              undo: undo.slice(0, -1),
              redo: [...redo, previous],
              selected: previous.from,
            });
            drafts.change(id, saved, { [previous.field]: previous.before });
          }
        : undefined,
    redo:
      next && next.before === value[next.field]
        ? () => {
            drafts.update(id, {
              undo: [...undo, next],
              selected: next.to,
              redo: redo.slice(0, -1),
            });
            drafts.change(id, saved, { [next.field]: next.after });
          }
        : undefined,
    clear: () => {
      if (entry?.pending) return;
      drafts.clear(id);
      drafts.update(id, { undo: [], redo: [], selected: undefined });
    },
    submit: () =>
      drafts.submit(id, saved, async (changes) => {
        try {
          return editorFields(await save(id, changes));
        } catch (error) {
          if (drafts.store.getState().get(id)?.pending === changes)
            drafts.update(id, { error: describeError(error).message });
          throw error;
        }
      }),
  };
};
