/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import { EmailVariablePicker } from '@template/ui/components/email/EmailVariablePicker';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Label } from '@template/ui/components/primitives/Label';
import {
  type EmailTemplateEditorProps,
  type EmailTemplateFields,
  useEmailTemplateEditor,
} from '@template/ui/hooks/email/useEmailTemplateEditor';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';

type Props = EmailTemplateEditorProps & {
  source: RuleBuilderSource | undefined;
  decoration: Decoration | undefined;
  preview?: (value: EmailTemplateFields) => ReactNode;
};

const EmailFields = ({ source, decoration, preview, ...props }: Props) => {
  const draft = useEmailTemplateEditor(props);
  const copy = useLocalization(emailTemplateEditor);
  const subjectId = useId();
  const bodyId = useId();
  const body = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<{ start: number; end: number; text: string } | null>(null);
  const [needsSelection, setNeedsSelection] = useState(false);
  const caret = useRef<{ position: number; scrollTop: number } | null>(null);
  const { subject, mjml } = draft.value;

  useLayoutEffect(() => {
    const insertion = caret.current;
    caret.current = null;
    selection.current = null;
    if (!insertion || !body.current || body.current.value !== mjml) return;
    body.current.setSelectionRange(insertion.position, insertion.position);
    body.current.focus();
    body.current.scrollTop = insertion.scrollTop;
  }, [mjml]);

  const insertAtSelection = (snippet: string) => {
    const input = body.current;
    const range = selection.current;
    if (!input || input.value !== mjml) return;
    if (!range || range.text !== mjml || range.end > mjml.length) {
      setNeedsSelection(true);
      input.focus();
      return;
    }
    const next = mjml.slice(0, range.start) + snippet + mjml.slice(range.end);
    const position = range.start + snippet.length;
    if (next === mjml) {
      input.focus();
      input.setSelectionRange(position, position);
      return;
    }
    caret.current = { position, scrollTop: input.scrollTop };
    draft.change({ mjml: next });
  };

  return (
    <>
      <section className="min-w-0 space-y-5 p-5 sm:p-6" aria-label={props.template.name}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">{props.template.name}</h2>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!draft.dirty || draft.pending}
              onClick={draft.clear}
            >
              {copy.clear}
            </Button>
            <Button
              type="button"
              size="sm"
              aria-label={copy.save}
              disabled={!source || !draft.dirty || draft.pending}
              onClick={draft.submit}
            >
              {draft.pending ? copy.saving : copy.save}
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor={subjectId}>{copy.subject}</Label>
          <Input
            id={subjectId}
            value={subject}
            onChange={(event) => draft.change({ subject: event.currentTarget.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={bodyId}>{copy.body}</Label>
          <textarea
            ref={body}
            id={bodyId}
            rows={12}
            spellCheck={false}
            aria-describedby={`${bodyId}-help`}
            className="block w-full rounded-md border border-input bg-background px-4 py-3 font-mono text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={mjml}
            onBlur={({ currentTarget }) => {
              setNeedsSelection(false);
              selection.current = {
                start: currentTarget.selectionStart,
                end: currentTarget.selectionEnd,
                text: currentTarget.value,
              };
            }}
            onChange={(event) => draft.change({ mjml: event.currentTarget.value })}
          />
          <div className="flex flex-wrap items-center gap-3">
            {source && decoration && (
              <EmailVariablePicker
                source={source}
                decoration={decoration}
                onInsert={insertAtSelection}
              />
            )}
            <p
              id={`${bodyId}-help`}
              role="status"
              className={needsSelection ? 'text-sm font-medium' : 'text-sm text-muted-foreground'}
            >
              {needsSelection ? copy.missingSelection : copy.selection}
            </p>
          </div>
        </div>
        {draft.failed && (
          <p role="alert" className="text-sm text-destructive">
            {copy.failed}
          </p>
        )}
      </section>
      {preview?.(draft.value)}
    </>
  );
};

export const EmailTemplateEditor = (props: Props) => (
  <EmailFields key={props.template.id} {...props} />
);
