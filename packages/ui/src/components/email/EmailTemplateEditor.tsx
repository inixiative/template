/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { CommunicationKind } from '@template/db/generated/client/enums';
import { emailOwnerHasOptionalChildInheritance } from '@template/shared/email';
import { EmailComponentRefs } from '@template/ui/components/email/EmailComponentRefs';
import {
  EMAIL_TEMPLATE_FIELDS,
  EmailEditorControls,
  emailEditorMode,
} from '@template/ui/components/email/EmailEditorControls';
import { EmailEditorHeader } from '@template/ui/components/email/EmailEditorHeader';
import { EMAIL_MJML_TEXTAREA_CLASS } from '@template/ui/components/email/EmailEditorLayout';
import { EmailPreview } from '@template/ui/components/email/EmailPreview';
import { EmailVariablePicker } from '@template/ui/components/email/EmailVariablePicker';
import { DetailPanel } from '@template/ui/components/layout/DetailPanel';
import {
  Badge,
  Checkbox,
  Input,
  Label,
  Select,
  SkeletonText,
  SlugInput,
} from '@template/ui/components/primitives';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useDebounce } from '@template/ui/hooks/useDebounce';
import { type UseEditorResult, useEditor } from '@template/ui/hooks/useEditor';
import { type ModelPermissions, usePermissions } from '@template/ui/hooks/usePermissions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import {
  type EmailTemplateRecord,
  emailTemplateQueries,
} from '@template/ui/lib/email/emailTemplateQueries';
import { enumToSelectOptions } from '@template/ui/lib/enumOptions';
import { EDITOR_DRAFT, type EditorDraftOf, type EditorKeyOf } from '@template/ui/store';
import { pick } from 'es-toolkit';
import { useMemo, useRef, useState } from 'react';

type TemplateDraft = EditorDraftOf<'emailTemplate'>;

const KIND_OPTIONS = enumToSelectOptions<CommunicationKind>(CommunicationKind).filter(
  (option) => option.value !== CommunicationKind.system,
);

export type EmailTemplateEditorProps = {
  template?: EmailTemplateRecord;
  ownerModel?: OwnerModel;
  onCreated?: (id: string) => void;
  onDeleted?: () => void;
  onCancelDraft?: () => void;
};

type EmailTemplateEditorViewProps = EmailTemplateEditorProps & {
  permissions: ModelPermissions;
  editor: UseEditorResult<TemplateDraft>;
};

const EmailTemplateEditorView = ({
  template,
  ownerModel,
  permissions,
  editor,
  onCreated,
  onDeleted,
  onCancelDraft,
}: EmailTemplateEditorViewProps) => {
  const { context, owner, isOwned, canCreate } = permissions;
  const queries = emailTemplateQueries(context, { ownerModel });

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const mode = emailEditorMode(template, permissions, isCustomizing || editor.isDirty);
  const isEditing = mode !== 'view';

  const [activeField, setActiveField] = useState<'subject' | 'mjml'>('mjml');
  const subjectRef = useRef<HTMLInputElement>(null);
  const mjmlRef = useRef<HTMLTextAreaElement>(null);

  const debouncedNewSlug = useDebounce(editor.value.slug.trim() || undefined, 300);
  const lensSlug = template?.slug ?? debouncedNewSlug;
  const lensLocale = editor.value.locale?.trim() || 'en';
  const lensSlot =
    isEditing && canCreate && lensSlug ? queries.readLens(lensSlug, lensLocale) : null;

  const insertSnippet = (snippet: string, caretOffset?: number) => {
    const field = snippet.includes('\n') ? 'mjml' : activeField;
    if (field !== activeField) setActiveField(field);
    const node = field === 'subject' ? subjectRef.current : mjmlRef.current;
    const current = editor.value[field] ?? '';
    const start = node?.selectionStart ?? current.length;
    const end = node?.selectionEnd ?? current.length;
    editor.update(
      { [field]: `${current.slice(0, start)}${snippet}${current.slice(end)}` },
      { commit: true },
    );
    const caret = start + (caretOffset ?? snippet.length);
    requestAnimationFrame(() => {
      if (!node?.isConnected) return;
      node.focus();
      node.setSelectionRange(caret, caret);
    });
  };

  const heading = !template
    ? editor.value.name.trim() || 'New email template'
    : editor.value.name.trim() || template.name;

  return (
    <DetailPanel
      header={
        <EmailEditorHeader
          heading={heading}
          mode={mode}
          isDirty={editor.isDirty}
          record={template}
          isOwned={isOwned}
          meta={
            template && (
              <>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                  {template.slug}
                </code>
                <Badge tone="muted">{template.locale}</Badge>
                <Badge tone="muted">{template.kind}</Badge>
              </>
            )
          }
          controls={
            <EmailEditorControls
              model="emailTemplate"
              record={template}
              editor={editor}
              mode={mode}
              ownerModel={ownerModel}
              canCustomize={Boolean(template && !isOwned && canCreate)}
              onCustomize={() => setIsCustomizing(true)}
              onCancel={mode === 'override' ? () => setIsCustomizing(false) : onCancelDraft}
              onCreated={(id) => {
                setIsCustomizing(false);
                onCreated?.(id);
              }}
              onDeleted={onDeleted}
              onSavingChange={setIsSubmittingCreate}
              onError={setError}
            />
          }
          error={error}
        />
      }
      split={canCreate ? <EmailPreview draft={editor.value} ownerModel={ownerModel} /> : undefined}
    >
      <div className="min-w-0 space-y-4 p-6">
        {isEditing ? (
          <fieldset disabled={isSubmittingCreate} className="min-w-0 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email-template-name">Name</Label>
                <Input
                  id="email-template-name"
                  placeholder="Welcome email"
                  {...editor.textField('name')}
                />
              </div>
              {mode === 'create' && (
                <div className="space-y-1.5">
                  <Label htmlFor="email-template-slug">Slug</Label>
                  <SlugInput
                    id="email-template-slug"
                    placeholder="welcome-email"
                    {...editor.valueField('slug')}
                  />
                </div>
              )}
            </div>

            {mode === 'create' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="email-template-locale">Locale</Label>
                  <Input
                    id="email-template-locale"
                    placeholder="en"
                    {...editor.textField('locale')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email-template-kind">Kind</Label>
                  <Select
                    id="email-template-kind"
                    options={KIND_OPTIONS}
                    value={editor.value.kind ?? CommunicationKind.activity}
                    onChange={(kind) => editor.update({ kind }, { commit: true })}
                  />
                </div>
              </div>
            )}

            {lensSlot && (
              <div className="space-y-1.5">
                <Label>Variables</Label>
                <Skeleton query={{ ...lensSlot, staleTime: Number.POSITIVE_INFINITY }}>
                  {(lens) =>
                    lens ? (
                      <EmailVariablePicker
                        source={lens.source}
                        decoration={lens.decoration}
                        onInsert={insertSnippet}
                      />
                    ) : (
                      <div className="flex h-10 w-full items-center rounded-md border border-input bg-background px-3">
                        <SkeletonText width="10rem" />
                      </div>
                    )
                  }
                </Skeleton>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email-template-subject">Subject</Label>
              <Input
                ref={subjectRef}
                id="email-template-subject"
                placeholder="Subject line"
                onFocus={() => setActiveField('subject')}
                {...editor.textField('subject')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email-template-mjml">MJML</Label>
              <textarea
                ref={mjmlRef}
                id="email-template-mjml"
                className={EMAIL_MJML_TEXTAREA_CLASS}
                spellCheck={false}
                onFocus={() => setActiveField('mjml')}
                {...editor.textField('mjml')}
              />
            </div>

            {emailOwnerHasOptionalChildInheritance(owner.ownerModel) && (
              <Checkbox
                id="email-template-inherit-to-spaces"
                labelClassName="flex items-center gap-2 text-sm"
                {...editor.checkboxField('inheritToSpaces')}
              >
                Allow spaces to inherit this template
              </Checkbox>
            )}
          </fieldset>
        ) : (
          <>
            <p className="text-sm font-medium">{template?.subject || 'No subject'}</p>
            <pre className="overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-4 font-mono text-xs">
              {template?.mjml}
            </pre>
          </>
        )}
        {template && (
          <EmailComponentRefs
            componentSlugs={template.componentSlugs}
            missingComponentSlugs={template.missingComponentSlugs}
          />
        )}
      </div>
    </DetailPanel>
  );
};

const EmailTemplateDraftEditor = (props: Omit<EmailTemplateEditorProps, 'template'>) => {
  const permissions = usePermissions('emailTemplate', undefined, props.ownerModel);
  const editor = useEditor('emailTemplate', { ownerKey: permissions.ownerKey, id: EDITOR_DRAFT });
  return <EmailTemplateEditorView {...props} permissions={permissions} editor={editor} />;
};

const EmailTemplateRecordEditor = ({
  template,
  ...props
}: Omit<EmailTemplateEditorProps, 'template'> & { template: EmailTemplateRecord }) => {
  const permissions = usePermissions('emailTemplate', template, props.ownerModel);
  const key = useMemo<EditorKeyOf<'emailTemplate'>>(
    () => ({ ownerKey: permissions.ownerKey, id: template.id }),
    [permissions.ownerKey, template.id],
  );
  const baseline = useMemo(() => pick(template, EMAIL_TEMPLATE_FIELDS), [template]);
  const editor = useEditor('emailTemplate', key, baseline);
  return (
    <EmailTemplateEditorView
      {...props}
      template={template}
      permissions={permissions}
      editor={editor}
    />
  );
};

export const EmailTemplateEditor = ({ template, ...props }: EmailTemplateEditorProps) =>
  template ? (
    <EmailTemplateRecordEditor {...props} template={template} />
  ) : (
    <EmailTemplateDraftEditor {...props} />
  );
