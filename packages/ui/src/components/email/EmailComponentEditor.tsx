/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { emailOwnerHasOptionalChildInheritance } from '@template/shared/email';
import { EmailComponentRefs } from '@template/ui/components/email/EmailComponentRefs';
import { EmailEditorControls } from '@template/ui/components/email/EmailEditorControls';
import { EmailEditorHeader } from '@template/ui/components/email/EmailEditorHeader';
import { EMAIL_MJML_TEXTAREA_CLASS } from '@template/ui/components/email/EmailEditorLayout';
import { DetailPanel } from '@template/ui/components/layout/DetailPanel';
import { Badge, Checkbox, Input, Label, SlugInput } from '@template/ui/components/primitives';
import { useEditor } from '@template/ui/hooks/useEditor';
import { usePermissions } from '@template/ui/hooks/usePermissions';
import type { EmailComponentRecord } from '@template/ui/lib/email/emailComponentQueries';
import { EDITOR_DRAFT, type EditorDraftOf, type EditorKeyOf } from '@template/ui/store';
import { pick } from 'es-toolkit';
import { useMemo, useState } from 'react';

type ComponentDraft = EditorDraftOf<'emailComponent'>;

const EMPTY_COMPONENT: ComponentDraft = {
  slug: '',
  locale: 'en',
  mjml: '<mj-section>\n  <mj-column>\n    <mj-text>Reusable section</mj-text>\n  </mj-column>\n</mj-section>',
  inheritToSpaces: true,
};

const toDraft = (component?: EmailComponentRecord): ComponentDraft =>
  component ? pick(component, ['slug', 'locale', 'mjml', 'inheritToSpaces']) : EMPTY_COMPONENT;

export type EmailComponentEditorProps = {
  component?: EmailComponentRecord;
  onCreated?: (record: EmailComponentRecord) => void;
  onDeleted?: (id: string) => void;
  onCancelDraft?: () => void;
};

export const EmailComponentEditor = ({
  component,
  onCreated,
  onDeleted,
  onCancelDraft,
}: EmailComponentEditorProps) => {
  const permissions = usePermissions('emailComponent', component);
  const { owner, ownerKey, isOwned, canCreate, canManage } = permissions;

  const isNew = !component;
  const key = useMemo<EditorKeyOf<'emailComponent'>>(
    () => ({ ownerKey, id: component?.id ?? EDITOR_DRAFT }),
    [ownerKey, component?.id],
  );
  const baseline = useMemo(() => toDraft(component), [component]);
  const editor = useEditor('emailComponent', key, baseline);

  const [isCustomizing, setIsCustomizing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const isOverride = Boolean(
    component && !isOwned && canCreate && (isCustomizing || editor.isDirty),
  );
  const isEditing = (isNew && canCreate) || canManage || isOverride;

  const heading = isNew ? editor.value.slug.trim() || 'New email component' : component.slug;

  return (
    <DetailPanel
      header={
        <EmailEditorHeader
          heading={heading}
          headingClassName="font-mono"
          isEditing={isEditing}
          isOverride={isOverride}
          isDirty={editor.isDirty}
          record={component}
          isOwned={isOwned}
          meta={component && <Badge tone="muted">{component.locale}</Badge>}
          controls={
            <EmailEditorControls
              model="emailComponent"
              record={component}
              editor={editor}
              permissions={permissions}
              isOverride={isOverride}
              isEditing={isEditing}
              onCustomize={() => setIsCustomizing(true)}
              onCancel={isOverride ? () => setIsCustomizing(false) : onCancelDraft}
              onCreated={(created) => {
                setIsCustomizing(false);
                onCreated?.(created);
              }}
              onDeleted={onDeleted}
              onError={setError}
            />
          }
          error={error}
        />
      }
    >
      <div className="min-w-0 space-y-4 p-6">
        {isEditing ? (
          <>
            {isNew && (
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
          </>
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
