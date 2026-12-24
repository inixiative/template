/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeCreateWebhookSubscriptionData } from '@template/sdk';
import { Button, Input, Label, Modal, Select } from '@template/ui/components';
import { enumToSelectOptions } from '@template/ui/lib/enumOptions';
import { memo, useState } from 'react';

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

type CreateWebhookModalProps = {
  onClose: () => void;
  onSubmit: (data: CreateWebhookFormData) => void;
  isSaving: boolean;
};

export const CreateWebhookModal = memo(
  ({ onClose, onSubmit, isSaving }: CreateWebhookModalProps) => {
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
      <Modal isOpen onClose={onClose} isSaving={isSaving} title="Create webhook">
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
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || isSaving}>
              Create webhook
            </Button>
          </div>
        </form>
      </Modal>
    );
  },
);
