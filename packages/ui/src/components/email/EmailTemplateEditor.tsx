/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import { emailModes } from '@template/ui/components/email/EmailModes.localization';
import { EmailSourceEditor } from '@template/ui/components/email/EmailSourceEditor';
import { emailTemplateEditor } from '@template/ui/components/email/EmailTemplateEditor.localization';
import { EmailVisualEditor } from '@template/ui/components/email/EmailVisualEditor';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Label } from '@template/ui/components/primitives/Label';
import { Tabs, tabElementId } from '@template/ui/components/primitives/Tabs';
import {
  type EmailTemplateEditorProps,
  type EmailTemplateFields,
  useEmailTemplateEditor,
} from '@template/ui/hooks/email/useEmailTemplateEditor';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';
import { type ReactNode, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

type Props = EmailTemplateEditorProps & {
  source: RuleBuilderSource | undefined;
  decoration: Decoration | undefined;
  preview?: (value: EmailTemplateFields) => ReactNode;
};

const EmailFields = ({ source, decoration, preview, ...props }: Props) => {
  const draft = useEmailTemplateEditor(props);
  const copy = useLocalization(emailTemplateEditor);
  const subjectId = useId();
  const body = useRef<HTMLTextAreaElement>(null);
  const { subject, mjml } = draft.value;
  const modes = useLocalization(emailModes);
  const doc = useMemo(() => parseEmailBlocks(mjml), [mjml]);
  const [initial] = useState(() => (doc ? 'visual' : 'source'));
  const mode = draft.mode ?? initial;
  const typing = useRef({});
  const newStep = () => {
    typing.current = {};
  };
  const selected = Math.min(draft.selected ?? -1, Math.max(0, (doc?.blocks.length ?? 0) - 1));
  const highlight = useRef(false);
  const switchMode = (next: string) => {
    if (mode === next) return;
    highlight.current = mode === 'visual' && next === 'source' && draft.selected !== undefined;
    if (mode === 'source' && body.current && doc) {
      const offset = body.current.selectionStart;
      const index = doc.blocks.findIndex((b) => offset >= b.from && offset < b.to);
      if (index >= 0) draft.select(index);
    }
    draft.switchMode(next);
  };
  useLayoutEffect(() => {
    if (!highlight.current || mode !== 'source') return;
    highlight.current = false;
    const block = doc?.blocks[selected];
    if (!block || !body.current) return;
    body.current.focus();
    const offset = block.fields?.content?.from ?? block.from;
    body.current.setSelectionRange(offset, offset);
    const lines = mjml.slice(0, block.from).split('\n').length;
    body.current.scrollTop = (lines - 3) * 24;
  }, [mode, doc, selected, mjml]);

  return (
    <>
      <section
        className="min-w-0 space-y-4 p-4"
        onFocusCapture={newStep}
        onPointerDownCapture={newStep}
        onPasteCapture={newStep}
        onCutCapture={newStep}
        onKeyDownCapture={(event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.key.startsWith('Arrow') ||
            ['Home', 'End', 'PageUp', 'PageDown', 'Enter'].includes(event.key)
          )
            newStep();
        }}
        onKeyDown={(event) => {
          if (
            event.key.toLowerCase() !== 'z' ||
            !(event.metaKey || event.ctrlKey) ||
            event.altKey ||
            event.nativeEvent.isComposing
          )
            return;
          if (
            !(
              event.target instanceof HTMLTextAreaElement ||
              event.target instanceof HTMLInputElement
            ) ||
            event.target.getAttribute('role') === 'combobox'
          )
            return;
          event.preventDefault();
          typing.current = {};
          if (event.shiftKey) draft.redo?.();
          else draft.undo?.();
        }}
        aria-label={props.template.name}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">{props.template.name}</h2>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label={modes.undo}
              title={modes.undo}
              disabled={!draft.undo}
              onClick={draft.undo}
            >
              <Icon icon="lucide:undo-2" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label={modes.redo}
              title={modes.redo}
              disabled={!draft.redo}
              onClick={draft.redo}
            >
              <Icon icon="lucide:redo-2" />
            </Button>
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
            onChange={(event) =>
              draft.change({ subject: event.currentTarget.value }, typing.current)
            }
          />
        </div>
        {draft.failed && (
          <p role="alert" className="whitespace-pre-wrap break-words text-sm text-destructive">
            {copy.failed} {draft.error}
          </p>
        )}
        <Tabs
          className="gap-3"
          activeTab={mode}
          onTabChange={switchMode}
          tabs={[
            { id: 'visual', label: modes.visual },
            { id: 'source', label: modes.source },
            {
              id: 'ai',
              label: (
                <>
                  {modes.ai}
                  <span className="hidden rounded bg-muted px-1.5 py-0.5 text-xs md:inline">
                    {modes.soon}
                  </span>
                </>
              ),
            },
          ]}
        />
        <div role="tabpanel" aria-labelledby={tabElementId(mode)}>
          {mode === 'visual' && (
            <EmailVisualEditor
              doc={doc}
              selected={selected}
              mjml={mjml}
              onChange={(text, writing, index) =>
                draft.change({ mjml: text }, writing ? typing.current : undefined, index)
              }
              onSelect={draft.select}
              openSource={() => switchMode('source')}
            />
          )}
          {mode === 'ai' && (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center">
              <Icon icon="lucide:messages-square" className="size-7 text-muted-foreground" />
              <h3 className="font-medium">{modes.soon}</h3>
              <p className="max-w-xs text-sm text-muted-foreground">{modes.about}</p>
            </div>
          )}
          {mode === 'source' && (
            <EmailSourceEditor
              body={body}
              source={source}
              decoration={decoration}
              mjml={mjml}
              change={(text, writing) =>
                draft.change({ mjml: text }, writing ? typing.current : undefined)
              }
            />
          )}
        </div>
      </section>
      {preview?.(draft.value)}
    </>
  );
};

export const EmailTemplateEditor = (props: Props) => (
  <EmailFields key={props.template.id} {...props} />
);
