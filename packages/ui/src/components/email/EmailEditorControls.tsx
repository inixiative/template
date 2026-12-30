/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import { Button, EditorControls } from '@template/ui/components/primitives';
import { useConfirmation } from '@template/ui/hooks/useConfirmation';
import type { EditorHandle } from '@template/ui/hooks/useEditor';
import type { ModelPermissions } from '@template/ui/hooks/usePermissions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import {
  type EmailComponentRecord,
  emailComponentQueries,
} from '@template/ui/lib/email/emailComponentQueries';
import {
  type EmailTemplateRecord,
  emailTemplateQueries,
} from '@template/ui/lib/email/emailTemplateQueries';
import { type EditorDraftOf, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { compact, pick } from 'es-toolkit';
import { useEffect, useRef, useState } from 'react';

type TemplateDraft = EditorDraftOf<'emailTemplate'>;
type ComponentDraft = EditorDraftOf<'emailComponent'>;

const TEMPLATE_UPDATE_FIELDS = ['name', 'subject', 'mjml', 'inheritToSpaces'] as const;
export const EMAIL_TEMPLATE_FIELDS = ['slug', 'locale', 'kind', ...TEMPLATE_UPDATE_FIELDS] as const;

const COMPONENT_UPDATE_FIELDS = ['mjml', 'inheritToSpaces'] as const;
export const EMAIL_COMPONENT_FIELDS = ['slug', 'locale', ...COMPONENT_UPDATE_FIELDS] as const;

export type EmailEditorMode = 'view' | 'create' | 'edit' | 'override';

export const emailEditorMode = (
  record: { id: string } | undefined,
  permissions: Pick<ModelPermissions, 'isOwned' | 'canCreate' | 'canManage'>,
  isCustomizingOrDirty: boolean,
): EmailEditorMode => {
  if (!record) return permissions.canCreate ? 'create' : 'view';
  if (permissions.isOwned) return permissions.canManage ? 'edit' : 'view';
  return permissions.canCreate && isCustomizingOrDirty ? 'override' : 'view';
};

type CommonControlsProps = {
  mode: EmailEditorMode;
  ownerModel?: OwnerModel;
  canCustomize?: boolean;
  onCustomize: () => void;
  onCancel?: () => void;
  onCreated?: (id: string) => void;
  onDeleted?: () => void;
  onSavingChange?: (saving: boolean) => void;
  onError?: (error: unknown) => void;
};

export type EmailEditorControlsProps = CommonControlsProps &
  (
    | {
        model: 'emailTemplate';
        record?: EmailTemplateRecord;
        editor: EditorHandle<TemplateDraft>;
      }
    | {
        model: 'emailComponent';
        record?: EmailComponentRecord;
        editor: EditorHandle<ComponentDraft>;
      }
  );

export const EmailEditorControls = (props: EmailEditorControlsProps) => {
  const {
    model,
    record,
    mode,
    ownerModel,
    canCustomize = false,
    onCustomize,
    onCancel,
    onCreated,
    onDeleted,
    onSavingChange,
    onError,
  } = props;
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const queryClient = useQueryClient();
  const { confirm } = useConfirmation();
  const [isCheckingImpact, setIsCheckingImpact] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const queries =
    model === 'emailTemplate'
      ? emailTemplateQueries(context, { ownerModel })
      : emailComponentQueries(context, { ownerModel });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (props.model === 'emailTemplate') {
        const templateQueries = emailTemplateQueries(context, { ownerModel });
        const submitted = props.editor.value;
        if (mode === 'edit' && props.record) {
          const saved = await templateQueries.update(
            props.record.id,
            pick(submitted, TEMPLATE_UPDATE_FIELDS),
          );
          return { kind: 'updated' as const, saved: pick(saved, EMAIL_TEMPLATE_FIELDS), submitted };
        }
        const created = await templateQueries.create({
          ...submitted,
          locale: submitted.locale?.trim() ? submitted.locale : 'en',
          ...(mode === 'override' ? { kind: undefined } : {}),
        });
        return { kind: 'created' as const, id: created.id };
      }

      const componentQueries = emailComponentQueries(context, { ownerModel });
      const submitted = props.editor.value;
      if (mode === 'edit' && props.record) {
        const saved = await componentQueries.update(
          props.record.id,
          pick(submitted, COMPONENT_UPDATE_FIELDS),
        );
        return { kind: 'updated' as const, saved: pick(saved, EMAIL_COMPONENT_FIELDS), submitted };
      }
      const created = await componentQueries.create({
        ...submitted,
        locale: submitted.locale?.trim() ? submitted.locale : 'en',
      });
      return { kind: 'created' as const, id: created.id };
    },
    onMutate: () => {
      onError?.(null);
      if (mode !== 'edit') onSavingChange?.(true);
    },
    onError: (err) => onError?.(err),
    onSuccess: async (result) => {
      if (result.kind === 'updated') {
        void queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
        (props.editor as EditorHandle<TemplateDraft | ComponentDraft>).markSaved(
          result.saved,
          result.submitted,
        );
        return;
      }
      await queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
      props.editor.remove();
      if (mountedRef.current) onCreated?.(result.id);
    },
    onSettled: () => onSavingChange?.(false),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => queries.delete(id),
    onMutate: () => onError?.(null),
    onError: (err) => onError?.(err),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
      props.editor.remove();
      if (mountedRef.current) onDeleted?.();
    },
  });

  if (mode === 'view') {
    if (!canCustomize) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={onCustomize}>
          Customize
        </Button>
      </div>
    );
  }

  const handleDelete = async () => {
    if (!record || isCheckingImpact || deleteMutation.isPending) return;
    setIsCheckingImpact(true);
    onError?.(null);
    try {
      let title: string;
      let description: string;
      try {
        if (props.model === 'emailTemplate') {
          const impact = await emailTemplateQueries(context, { ownerModel }).deleteImpact(
            record.id,
          );
          title = `Delete ${props.record?.name ?? ''}?`;
          description = impact.overrideTemplateCount
            ? `${impact.overrideTemplateCount} child workspace override(s) inherit from this template.`
            : 'This template will be removed from this workspace.';
        } else {
          const impact = await emailComponentQueries(context, { ownerModel }).deleteImpact(
            record.id,
          );
          title = `Delete ${props.record?.slug ?? ''}?`;
          const notes = compact([
            impact.degradedTemplateCount &&
              `${impact.degradedTemplateCount} template(s) will have a missing component reference.`,
            impact.fallbackTemplateCount &&
              `${impact.fallbackTemplateCount} template(s) will fall back to an inherited version.`,
          ]);
          description = notes.join(' ') || 'This component will be removed from this workspace.';
        }
      } catch (err) {
        if (mountedRef.current) onError?.(err);
        return;
      }
      if (!mountedRef.current) return;
      const confirmed = await confirm(
        <Confirmation
          title={title}
          description={description}
          confirmLabel={model === 'emailTemplate' ? 'Delete template' : 'Delete component'}
          variant="destructive"
        />,
      );
      if (confirmed && mountedRef.current) deleteMutation.mutate(record.id);
    } finally {
      if (mountedRef.current) setIsCheckingImpact(false);
    }
  };

  let canSave = props.editor.isDirty;
  if (props.model === 'emailTemplate') {
    const { name, slug, mjml } = props.editor.value;
    if (mode === 'create') canSave = Boolean(name.trim() && slug.trim() && mjml.trim());
    else if (mode === 'override') canSave = Boolean(name.trim() && mjml.trim());
  } else {
    const { slug, mjml } = props.editor.value;
    if (mode === 'create') canSave = Boolean(slug.trim() && mjml.trim());
    else if (mode === 'override') canSave = Boolean(mjml.trim());
  }

  let saveLabel = 'Save';
  if (mode === 'create') {
    saveLabel = model === 'emailTemplate' ? 'Create template' : 'Create component';
  } else if (mode === 'override') saveLabel = 'Save override';

  return (
    <EditorControls
      editor={props.editor}
      showReset={mode !== 'create'}
      submitLabel={saveLabel}
      submittingLabel="Saving…"
      isPending={saveMutation.isPending}
      canSave={canSave}
      onCancel={mode === 'create' || mode === 'override' ? () => onCancel?.() : undefined}
      onSubmit={() => saveMutation.mutate()}
      leading={
        mode === 'edit' && record ? (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isCheckingImpact || deleteMutation.isPending}
            onClick={() => void handleDelete()}
          >
            Delete
          </Button>
        ) : undefined
      }
    />
  );
};
