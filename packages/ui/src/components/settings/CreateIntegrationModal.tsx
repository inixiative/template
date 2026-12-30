/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeCreateIntegrationData } from '@template/sdk';
import { EditorControls, Input, Label, Modal, Select } from '@template/ui/components';
import { useEditor } from '@template/ui/hooks/useEditor';
import type { SelectOption } from '@template/ui/lib/enumOptions';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import { createIntegrationCopy } from '@template/ui/lib/integrations/createIntegrationCopy';
import { type EditorKeyOf, editorEmptyDraft } from '@template/ui/store';
import { memo, useMemo } from 'react';

type CreateIntegrationFormData = Pick<
  MeCreateIntegrationData['body'],
  'name' | 'provider' | 'integrationFamilyId'
>;

type CreateIntegrationModalProps = {
  draftKey: EditorKeyOf<'integration'>;
  provider: IntegrationProvider | null;
  integrationFamilyChoices?: readonly SelectOption[];
  onClose: () => void;
  onSubmit: (data: CreateIntegrationFormData) => void;
  isSaving: boolean;
};

export const CreateIntegrationModal = memo(
  ({
    draftKey,
    provider,
    integrationFamilyChoices,
    onClose,
    onSubmit,
    isSaving,
  }: CreateIntegrationModalProps) => {
    const baseline = useMemo(() => editorEmptyDraft('integration', { provider }), [provider]);
    const editor = useEditor('integration', draftKey, baseline);

    const asksForFamily = Boolean(integrationFamilyChoices?.length);
    const hasName = Boolean(editor.value.name.trim());
    const validFamilyChoice = integrationFamilyChoices?.some(
      (choice) => choice.value === editor.value.integrationFamilyId,
    );
    const integrationFamilyId = validFamilyChoice ? (editor.value.integrationFamilyId ?? '') : '';
    const copy = createIntegrationCopy(provider);

    const handleSubmit = (event: React.FormEvent) => {
      event.preventDefault();
      if (!hasName || (asksForFamily && !integrationFamilyId)) return;
      onSubmit({
        name: editor.value.name,
        provider,
        ...(integrationFamilyId ? { integrationFamilyId } : {}),
      });
    };

    return (
      <Modal isOpen onClose={onClose} isSaving={isSaving} title={copy.title}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="integration-name">Integration name</Label>
            <Input
              id="integration-name"
              placeholder={copy.placeholder}
              autoFocus
              {...editor.textField('name')}
            />
            <p className="text-xs text-muted-foreground">{copy.hint}</p>
          </div>

          {asksForFamily ? (
            <div className="space-y-2">
              <Label htmlFor="integration-family">Family</Label>
              <Select
                id="integration-family"
                value={integrationFamilyId}
                onChange={(next) =>
                  editor.update({ integrationFamilyId: next || undefined }, { commit: true })
                }
                options={[
                  { value: '', label: 'Choose the family it shares access with', disabled: true },
                  ...(integrationFamilyChoices ?? []),
                ]}
              />
            </div>
          ) : null}

          <EditorControls
            editor={editor}
            showReset={false}
            submitLabel={copy.submit}
            submittingLabel="Saving…"
            isPending={isSaving}
            canSave={hasName && (!asksForFamily || Boolean(integrationFamilyId))}
            onCancel={onClose}
            className="pt-4"
          />
        </form>
      </Modal>
    );
  },
);
