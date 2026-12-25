/**
 * @atlas
 * @kind hook
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:appEvents, primitive:jobs
 */
import { db, HookTiming, registerDbHook } from '@template/db';
import type { BillingAccount } from '@template/db/generated/client/client';
import { BillingAccountStatus } from '@template/db/generated/client/enums';
import { emitAppEvent } from '#/appEvents/emit';
import {
  changedPairs,
  UPDATE_AND_UPSERT_ACTIONS,
  updateDataBeingWritten,
} from '#/hooks/shared/hookRows';
import { isSoftDeleteTransition } from '#/hooks/shared/softDeleteTransition';
import { enqueueJob } from '#/jobs/enqueue';

export const registerBillingAccountCancellationHook = () => {
  registerDbHook(
    'billingAccountCancellation:before',
    'BillingAccount',
    HookTiming.before,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options) => {
      const patch = updateDataBeingWritten(options);
      if (!patch?.deletedAt) return;
      patch.status = BillingAccountStatus.canceled;
      patch.isDefault = false;
    },
  );

  registerDbHook(
    'billingAccountCancellation:after',
    'BillingAccount',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options) => {
      for (const { result, previous } of changedPairs(options)) {
        if (!isSoftDeleteTransition(previous, result)) continue;
        const billingAccount = result as BillingAccount;
        const { status: previousStatus } = previous as BillingAccount;

        if (billingAccount.externalCustomerId)
          db.onCommit(async () => {
            await enqueueJob('cancelBillingAccount', {
              billingAccountId: billingAccount.id,
              provider: billingAccount.provider,
              externalSubscriptionId: billingAccount.externalSubscriptionId,
            });
          });
        if (previousStatus !== BillingAccountStatus.canceled)
          await emitAppEvent('billingAccount.statusChanged', { billingAccount, previousStatus });
      }
    },
  );
};
