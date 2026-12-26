/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import { EmailVariablePicker } from '@template/ui/components/email/EmailVariablePicker';
import { Label } from '@template/ui/components/primitives/Label';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { type RefObject, useId, useLayoutEffect, useRef, useState } from 'react';

type Props = {
  source: RuleBuilderSource | undefined;
  decoration: Decoration | undefined;
  mjml: string;
  body: RefObject<HTMLTextAreaElement | null>;
  change: (text: string, writing: boolean) => void;
};
export const EmailSourceEditor = ({ source, decoration, mjml, body, change }: Props) => {
  const copy = useLocalization(emailTemplateEditor);
  const bodyId = useId();
  const selection = useRef<{ start: number; end: number; text: string } | null>(null);
  const [needsSelection, setNeedsSelection] = useState(false);
  const caret = useRef<{ position: number; scrollTop: number } | null>(null);
  useLayoutEffect(() => {
    const insertion = caret.current;
    caret.current = null;
    selection.current = null;
    if (!insertion || !body.current || body.current.value !== mjml) return;
    body.current.setSelectionRange(insertion.position, insertion.position);
    body.current.focus();
    body.current.scrollTop = insertion.scrollTop;
  }, [body, mjml]);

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
    change(next, false);
  };

  return (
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
        onChange={(event) => change(event.currentTarget.value, true)}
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
  );
};
