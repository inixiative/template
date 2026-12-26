/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeCreateIntegrationData } from '@template/sdk';
import { Button, Input, Label, Modal, Select } from '@template/ui/components';
import type { SelectOption } from '@template/ui/lib/enumOptions';
import {
  type IntegrationProvider,
  integrationProviders,
} from '@template/ui/lib/integrationProviders';
import { memo, useState } from 'react';

type CreateIntegrationFormData = Pick<
  MeCreateIntegrationData['body'],
  'name' | 'provider' | 'integrationFamilyId'
>;

type CreateIntegrationModalProps = {
  provider: IntegrationProvider | null;
  integrationFamilyChoices?: readonly SelectOption[];
  onClose: () => void;
  onSubmit: (data: CreateIntegrationFormData) => void;
  isSaving: boolean;
};

const providerCopy = (label: string) => ({
  title: `Connect ${label}`,
  placeholder: `My ${label}`,
  hint: `Names are unique per owner, so you can connect several ${label} accounts.`,
  submit: 'Connect',
});

const customCopy = {
  title: 'Add custom integration',
  placeholder: 'My integration',
  hint: 'A custom integration has no provider. Names are unique per owner.',
  submit: 'Add',
};

export const CreateIntegrationModal = memo(
  ({
    provider,
    integrationFamilyChoices = [],
    onClose,
    onSubmit,
    isSaving,
  }: CreateIntegrationModalProps) => {
    const [name, setName] = useState('');
    const [integrationFamilyId, setIntegrationFamilyId] = useState(
      integrationFamilyChoices.length === 1 ? (integrationFamilyChoices[0]?.value ?? '') : '',
    );
    const asksForFamily = integrationFamilyChoices.length > 1;
    const trimmedName = name.trim();
    const copy = provider ? providerCopy(integrationProviders[provider].label) : customCopy;

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!trimmedName || (asksForFamily && !integrationFamilyId)) return;
      onSubmit({
        name: trimmedName,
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
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={copy.placeholder}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">{copy.hint}</p>
          </div>

          {asksForFamily ? (
            <div className="space-y-2">
              <Label htmlFor="integration-family">Family</Label>
              <Select
                id="integration-family"
                value={integrationFamilyId}
                onChange={setIntegrationFamilyId}
                options={[
                  { value: '', label: 'Choose the family it shares access with', disabled: true },
                  ...integrationFamilyChoices,
                ]}
              />
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!trimmedName || (asksForFamily && !integrationFamilyId) || isSaving}
            >
              {copy.submit}
            </Button>
          </div>
        </form>
      </Modal>
    );
  },
);
