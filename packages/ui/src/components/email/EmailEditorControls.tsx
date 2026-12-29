/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { isEqualValue } from '@inixiative/json-rules';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import { Button, EditorHistoryControls } from '@template/ui/components/primitives';
import { useConfirmation } from '@template/ui/hooks/useConfirmation';
import type { EditorHandle } from '@template/ui/hooks/useEditor';
import type { ModelPermissions } from '@template/ui/hooks/usePermissions';
import {
  type EmailComponentRecord,
  emailComponentQueries,
} from '@template/ui/lib/email/emailComponentQueries';
import {
  type EmailTemplateRecord,
  emailTemplateQueries,
} from '@template/ui/lib/email/emailTemplateQueries';
import { EDITOR_DRAFT, type EditorDraftOf, editorKey, useAppStore } from '@template/ui/store';
import type { EditorNamespace } from '@template/ui/store/types/editors';
import { compact, pick } from 'es-toolkit';
import { useEffect, useRef, useState } from 'react';

type TemplateDraft = EditorDraftOf<'emailTemplate'>;
type ComponentDraft = EditorDraftOf<'emailComponent'>;

const TEMPLATE_UPDATE_FIELDS = ['name', 'subject', 'mjml', 'inheritToSpaces'] as const;
const TEMPLATE_DRAFT_FIELDS = ['slug', 'locale', 'kind', ...TEMPLATE_UPDATE_FIELDS] as const;

const COMPONENT_UPDATE_FIELDS = ['mjml', 'inheritToSpaces'] as const;
const COMPONENT_DRAFT_FIELDS = ['slug', 'locale', ...COMPONENT_UPDATE_FIELDS] as const;

const preserveInFlightCreateEdits = <K extends 'emailTemplate' | 'emailComponent'>(
  model: K,
  ownerKey: string,
  previousId: string | typeof EDITOR_DRAFT,
  createdId: string,
  saved: EditorDraftOf<K>,
  submitted: EditorDraftOf<K>,
  updatableFields: readonly (keyof EditorDraftOf<K>)[],
) => {
  const namespace = useAppStore.getState().editors[model] as unknown as EditorNamespace<
    EditorDraftOf<K>,
    string
  >;
  const entry = namespace.records[editorKey({ ownerKey, id: previousId })];
  const current = entry?.versions[entry.index];
  if (!current) return;
  const inFlightPatch: Partial<EditorDraftOf<K>> = {};
  for (const field of updatableFields) {
    if (!isEqualValue(current[field], submitted[field])) inFlightPatch[field] = current[field];
  }
  if (Object.keys(inFlightPatch).length > 0) {
    namespace.update({ ownerKey, id: createdId }, inFlightPatch, { baseline: saved, commit: true });
  }
};

type CommonControlsProps = {
  permissions: ModelPermissions;
  isOverride: boolean;
  isEditing: boolean;
  onCustomize: () => void;
  onCancel?: () => void;
  onDeleted?: (id: string) => void;
  onError?: (error: unknown) => void;
};

export type EmailEditorControlsProps = CommonControlsProps &
  (
    | {
        model: 'emailTemplate';
        record?: EmailTemplateRecord;
        editor: EditorHandle<TemplateDraft>;
        onCreated?: (record: EmailTemplateRecord) => void;
      }
    | {
        model: 'emailComponent';
        record?: EmailComponentRecord;
        editor: EditorHandle<ComponentDraft>;
        onCreated?: (record: EmailComponentRecord) => void;
      }
  );

export const EmailEditorControls = (props: EmailEditorControlsProps) => {
  const { model, record, isOverride, isEditing, onCustomize, onCancel, onDeleted, onError } = props;
  const { context, ownerKey, isOwned, canCreate, canManage } = props.permissions;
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
            pick(submitted, TEMPLATE_UPDATE_FIELDS),
          );
          return { kind: 'updated' as const, saved: pick(saved, TEMPLATE_DRAFT_FIELDS), submitted };
        }
        const created = await templateQueries.create({
          ...submitted,
          slug: submitted.slug.trim(),
          locale: submitted.locale?.trim() || 'en',
          ...(isOverride ? { kind: undefined } : {}),
        });
        return {
          kind: 'created' as const,
          record: created,
          saved: pick(created, TEMPLATE_DRAFT_FIELDS),
          submitted,
        };
      }

      const componentQueries = emailComponentQueries(context);
      const submitted = props.editor.value;
      if (isOwned && props.record) {
        const saved = await componentQueries.update(
          props.record.id,
          pick(submitted, COMPONENT_UPDATE_FIELDS),
        );
        return { kind: 'updated' as const, saved: pick(saved, COMPONENT_DRAFT_FIELDS), submitted };
      }
      const created = await componentQueries.create({
        ...submitted,
        slug: submitted.slug.trim(),
        locale: submitted.locale?.trim() || 'en',
      });
      return {
        kind: 'created' as const,
        record: created,
        saved: pick(created, COMPONENT_DRAFT_FIELDS),
        submitted,
      };
    },
    onMutate: () => onError?.(null),
    onError: (err) => onError?.(err),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
      if (result.kind === 'updated') {
        (props.editor as EditorHandle<TemplateDraft | ComponentDraft>).markSaved(
          result.saved,
          result.submitted,
        );
        return;
      }
      const previousId = props.record?.id ?? EDITOR_DRAFT;
      const updatableFields =
        props.model === 'emailTemplate' ? TEMPLATE_UPDATE_FIELDS : COMPONENT_UPDATE_FIELDS;
      preserveInFlightCreateEdits(
        props.model,
        ownerKey,
        previousId,
        result.record.id,
        result.saved as EditorDraftOf<typeof props.model>,
        result.submitted as EditorDraftOf<typeof props.model>,
        updatableFields as readonly (keyof EditorDraftOf<typeof props.model>)[],
      );
      props.editor.remove();
      if (mountedRef.current) {
        (
          props.onCreated as
            | ((record: EmailTemplateRecord | EmailComponentRecord) => void)
            | undefined
        )?.(result.record);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => queries.delete(id),
    onMutate: () => onError?.(null),
    onError: (err) => onError?.(err),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: queries.list.queryKey });
      props.editor.remove();
      if (mountedRef.current) onDeleted?.(id);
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
