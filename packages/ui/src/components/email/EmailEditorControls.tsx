/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import { Button, EditorHistoryControls } from '@template/ui/components/primitives';
import { useConfirmation } from '@template/ui/hooks/useConfirmation';
import type { EditorHandle } from '@template/ui/hooks/useEditor';
import { usePermissions } from '@template/ui/hooks/usePermissions';
import {
  type EmailComponentRecord,
  emailComponentQueries,
} from '@template/ui/lib/email/emailComponentQueries';
import {
  type EmailTemplateRecord,
  emailTemplateQueries,
} from '@template/ui/lib/email/emailTemplateQueries';
import type { EditorDraftOf } from '@template/ui/store';
import { pick } from 'es-toolkit';
import { useEffect, useRef, useState } from 'react';

type TemplateDraft = EditorDraftOf<'emailTemplate'>;
type ComponentDraft = EditorDraftOf<'emailComponent'>;

const TEMPLATE_DRAFT_FIELDS = [
  'slug',
  'name',
  'locale',
  'kind',
  'subject',
  'mjml',
  'inheritToSpaces',
] as const;

const COMPONENT_DRAFT_FIELDS = ['slug', 'locale', 'mjml', 'inheritToSpaces'] as const;

export type EmailEditorControlsProps =
  | {
      model: 'emailTemplate';
      record?: EmailTemplateRecord;
      editor: EditorHandle<TemplateDraft>;
      isCustomizing: boolean;
      onCustomize: () => void;
      onCancel?: () => void;
      onCreated?: (id: string) => void;
      onDeleted?: () => void;
      onError?: (error: unknown) => void;
    }
  | {
      model: 'emailComponent';
      record?: EmailComponentRecord;
      editor: EditorHandle<ComponentDraft>;
      isCustomizing: boolean;
      onCustomize: () => void;
      onCancel?: () => void;
      onCreated?: (id: string) => void;
      onDeleted?: () => void;
      onError?: (error: unknown) => void;
    };

export const EmailEditorControls = (props: EmailEditorControlsProps) => {
  const { model, record, isCustomizing, onCustomize, onCancel, onCreated, onDeleted, onError } =
    props;
  const { context, isOwned, canCreate, canManage } = usePermissions(model, record);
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

  const isNew = !record;
  const isOverride = Boolean(
    record && !isOwned && canCreate && (isCustomizing || props.editor.isDirty),
  );
  const isEditing = (isNew && canCreate) || canManage || isOverride;

  const queries =
    model === 'emailTemplate' ? emailTemplateQueries(context) : emailComponentQueries(context);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (props.model === 'emailTemplate') {
        const templateQueries = emailTemplateQueries(context);
        const submitted = props.editor.value;
        if (isOwned && props.record) {
          const saved = await templateQueries.update(
            props.record.id,
            pick(submitted, ['name', 'subject', 'mjml', 'inheritToSpaces']),
          );
          return { kind: 'updated' as const, saved: pick(saved, TEMPLATE_DRAFT_FIELDS), submitted };
        }
        const created = await templateQueries.create({
          ...submitted,
          slug: submitted.slug.trim(),
          locale: submitted.locale?.trim() || 'en',
          ...(isOverride ? { kind: undefined } : {}),
        });
        return { kind: 'created' as const, id: created.id };
      }

      const componentQueries = emailComponentQueries(context);
      const submitted = props.editor.value;
      if (isOwned && props.record) {
        const saved = await componentQueries.update(
          props.record.id,
          pick(submitted, ['mjml', 'inheritToSpaces']),
        );
        return { kind: 'updated' as const, saved: pick(saved, COMPONENT_DRAFT_FIELDS), submitted };
      }
      const created = await componentQueries.create({
        ...submitted,
        slug: submitted.slug.trim(),
        locale: submitted.locale?.trim() || 'en',
      });
      return { kind: 'created' as const, id: created.id };
    },
    onMutate: () => onError?.(null),
    onError: (err) => onError?.(err),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
      if (result.kind === 'updated') {
        if (props.model === 'emailTemplate') {
          props.editor.markSaved(result.saved as TemplateDraft, result.submitted as TemplateDraft);
        } else {
          props.editor.markSaved(
            result.saved as ComponentDraft,
            result.submitted as ComponentDraft,
          );
        }
      } else {
        props.editor.remove();
        onCreated?.(result.id);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => queries.delete(id),
    onMutate: () => onError?.(null),
    onError: (err) => onError?.(err),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
      props.editor.remove();
      onDeleted?.();
    },
  });

  if (!isEditing) {
    if (!record || isOwned || !canCreate) return null;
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
          const impact = await emailTemplateQueries(context).deleteImpact(record.id);
          title = `Delete ${props.record?.name ?? ''}?`;
          description = impact.overrideTemplateCount
            ? `${impact.overrideTemplateCount} child workspace override(s) inherit from this template.`
            : 'This template will be removed from this workspace.';
        } else {
          const impact = await emailComponentQueries(context).deleteImpact(record.id);
          title = `Delete ${props.record?.slug ?? ''}?`;
          const notes = [
            impact.degradedTemplateCount
              ? `${impact.degradedTemplateCount} template(s) will have a missing component reference.`
              : null,
            impact.fallbackTemplateCount
              ? `${impact.fallbackTemplateCount} template(s) will fall back to an inherited version.`
              : null,
          ].filter(Boolean);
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
    if (isNew) canSave = Boolean(name.trim() && slug.trim() && mjml.trim());
    else if (isOverride) canSave = Boolean(name.trim() && mjml.trim());
  } else {
    const { slug, mjml } = props.editor.value;
    if (isNew) canSave = Boolean(slug.trim() && mjml.trim());
    else if (isOverride) canSave = Boolean(mjml.trim());
  }

  let saveLabel = 'Save';
  if (saveMutation.isPending) saveLabel = 'Saving…';
  else if (isNew) saveLabel = model === 'emailTemplate' ? 'Create template' : 'Create component';
  else if (isOverride) saveLabel = 'Save override';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <EditorHistoryControls editor={props.editor} showReset={!isNew} />
      {(isNew || isOverride) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            props.editor.remove();
            onCancel?.();
          }}
        >
          Cancel
        </Button>
      )}
      {canManage && record && (
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={isCheckingImpact || deleteMutation.isPending}
          onClick={() => void handleDelete()}
        >
          Delete
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        disabled={!canSave || saveMutation.isPending}
        onClick={() => saveMutation.mutate()}
      >
        {saveLabel}
      </Button>
    </div>
  );
};
