/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeCreateWebhookSubscriptionData } from '@template/sdk';
import { Button, Input, Label, Modal, Select } from '@template/ui/components';
import { enumToSelectOptions } from '@template/ui/lib/enumOptions';
import { useState } from 'react';

type CreateWebhookFormData = Pick<MeCreateWebhookSubscriptionData['body'], 'resourceModel' | 'url'>;
type WebhookModel = CreateWebhookFormData['resourceModel'];

const webhookModelValues = ['CustomerRelationship'] as const satisfies readonly WebhookModel[];
const webhookModelOptions = enumToSelectOptions<WebhookModel>(webhookModelValues);

const isHttpUrl = (value: string) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

type CreateWebhookFormProps = {
  onClose: () => void;
  onSubmit: (data: CreateWebhookFormData) => void;
  isSaving: boolean;
};

const CreateWebhookForm = ({ onClose, onSubmit, isSaving }: CreateWebhookFormProps) => {
  const [url, setUrl] = useState('');
  const [model, setModel] = useState<WebhookModel>(webhookModelValues[0]);
  const trimmedUrl = url.trim();
  const canSubmit = isHttpUrl(trimmedUrl);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({ url: trimmedUrl, resourceModel: model });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="webhook-url">Endpoint URL</Label>
        <Input
          id="webhook-url"
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/webhooks"
          autoFocus
        />
        <p className="text-xs text-muted-foreground">
          We send a signed POST request here when the model changes.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="webhook-model">Model</Label>
        <Select
          id="webhook-model"
          value={model}
          onChange={setModel}
          options={webhookModelOptions}
        />
      </div>

      <div className="flex justify-end gap-2 pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!canSubmit || isSaving}>
          Create webhook
        </Button>
      </div>
    </form>
  );
};

export const CreateWebhookModal = ({
  isOpen,
  ...form
}: CreateWebhookFormProps & { isOpen: boolean }) => (
  <Modal isOpen={isOpen} onClose={form.onClose} title="Create webhook">
    <CreateWebhookForm {...form} />
  </Modal>
);
