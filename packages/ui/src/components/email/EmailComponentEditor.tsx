/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { emailOwnerHasOptionalChildInheritance } from '@template/shared/email';
import { EmailComponentRefs } from '@template/ui/components/email/EmailComponentRefs';
import {
  EMAIL_COMPONENT_FIELDS,
  EmailEditorControls,
  emailEditorMode,
} from '@template/ui/components/email/EmailEditorControls';
import { EmailEditorHeader } from '@template/ui/components/email/EmailEditorHeader';
import { EMAIL_MJML_TEXTAREA_CLASS } from '@template/ui/components/email/EmailEditorLayout';
import { DetailPanel } from '@template/ui/components/layout/DetailPanel';
import { Badge, Checkbox, Input, Label, SlugInput } from '@template/ui/components/primitives';
import { type UseEditorResult, useEditor } from '@template/ui/hooks/useEditor';
import { type ModelPermissions, usePermissions } from '@template/ui/hooks/usePermissions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import type { EmailComponentRecord } from '@template/ui/lib/email/emailComponentQueries';
import { EDITOR_DRAFT, type EditorDraftOf, type EditorKeyOf } from '@template/ui/store';
import { pick } from 'es-toolkit';
import { useMemo, useState } from 'react';

type ComponentDraft = EditorDraftOf<'emailComponent'>;

export type EmailComponentEditorProps = {
  component?: EmailComponentRecord;
  ownerModel?: OwnerModel;
  onCreated?: (id: string) => void;
  onDeleted?: () => void;
  onCancelDraft?: () => void;
};

type EmailComponentEditorViewProps = EmailComponentEditorProps & {
  permissions: ModelPermissions;
  editor: UseEditorResult<ComponentDraft>;
};

const EmailComponentEditorView = ({
  component,
  ownerModel,
  permissions,
  editor,
  onCreated,
  onDeleted,
  onCancelDraft,
}: EmailComponentEditorViewProps) => {
  const { owner, isOwned, canCreate } = permissions;

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const mode = emailEditorMode(component, permissions, isCustomizing || editor.isDirty);

  const heading = !component ? editor.value.slug.trim() || 'New email component' : component.slug;

  return (
    <DetailPanel
      header={
        <EmailEditorHeader
          heading={heading}
          headingClassName="font-mono"
          mode={mode}
          isDirty={editor.isDirty}
          record={component}
          isOwned={isOwned}
          meta={component && <Badge tone="muted">{component.locale}</Badge>}
          controls={
            <EmailEditorControls
              model="emailComponent"
              record={component}
              editor={editor}
              mode={mode}
              ownerModel={ownerModel}
              canCustomize={Boolean(component && !isOwned && canCreate)}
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
    >
      <div className="min-w-0 space-y-4 p-6">
        {mode !== 'view' ? (
          <fieldset disabled={isSubmittingCreate} className="min-w-0 space-y-4">
            {mode === 'create' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="email-component-slug">Slug</Label>
                  <SlugInput
                    id="email-component-slug"
                    placeholder="brand-header"
                    {...editor.valueField('slug')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email-component-locale">Locale</Label>
                  <Input
                    id="email-component-locale"
                    placeholder="en"
                    {...editor.textField('locale')}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email-component-mjml">MJML</Label>
              <textarea
                id="email-component-mjml"
                className={EMAIL_MJML_TEXTAREA_CLASS}
                spellCheck={false}
                {...editor.textField('mjml')}
              />
            </div>

            {emailOwnerHasOptionalChildInheritance(owner.ownerModel) && (
              <Checkbox
                id="email-component-inherit-to-spaces"
                labelClassName="flex items-center gap-2 text-sm"
                {...editor.checkboxField('inheritToSpaces')}
              >
                Allow spaces to inherit this component
              </Checkbox>
            )}
          </fieldset>
        ) : (
          <pre className="overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-4 font-mono text-xs">
            {component?.mjml}
          </pre>
        )}

        {component && (
          <EmailComponentRefs
            componentSlugs={component.componentSlugs}
            missingComponentSlugs={component.missingComponentSlugs}
            expectations={component.expectations}
          />
        )}
      </div>
    </DetailPanel>
  );
};

const EmailComponentDraftEditor = (props: Omit<EmailComponentEditorProps, 'component'>) => {
  const permissions = usePermissions('emailComponent', undefined, props.ownerModel);
  const editor = useEditor('emailComponent', { ownerKey: permissions.ownerKey, id: EDITOR_DRAFT });
  return <EmailComponentEditorView {...props} permissions={permissions} editor={editor} />;
};

const EmailComponentRecordEditor = ({
  component,
  ...props
}: Omit<EmailComponentEditorProps, 'component'> & { component: EmailComponentRecord }) => {
  const permissions = usePermissions('emailComponent', component, props.ownerModel);
  const key = useMemo<EditorKeyOf<'emailComponent'>>(
    () => ({ ownerKey: permissions.ownerKey, id: component.id }),
    [permissions.ownerKey, component.id],
  );
  const baseline = useMemo(() => pick(component, EMAIL_COMPONENT_FIELDS), [component]);
  const editor = useEditor('emailComponent', key, baseline);
  return (
    <EmailComponentEditorView
      {...props}
      component={component}
      permissions={permissions}
      editor={editor}
    />
  );
};

export const EmailComponentEditor = ({ component, ...props }: EmailComponentEditorProps) =>
  component ? (
    <EmailComponentRecordEditor {...props} component={component} />
  ) : (
    <EmailComponentDraftEditor {...props} />
  );
