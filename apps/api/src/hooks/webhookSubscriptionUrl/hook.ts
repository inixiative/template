/**
 * @atlas
 * @kind hook
 * @partOf feature:webhooks
 * @uses infrastructure:prisma
 */
import { applyWriteDataOverPreviousRow, HookTiming, registerDbHook } from '@template/db';
import { rowsBeingWritten, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import { validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

export const registerWebhookSubscriptionUrlHook = () => {
  registerDbHook(
    'webhookSubscriptionUrl',
    'WebhookSubscription',
    HookTiming.before,
    WRITE_ACTIONS,
    async (options) => {
      for (const row of rowsBeingWritten(options)) {
        const { url } = applyWriteDataOverPreviousRow(undefined, row, {
          model: 'WebhookSubscription',
        });
        if (typeof url === 'string') validatePublicUrl(url, { label: 'Webhook URL' });
      }
    },
  );
};
