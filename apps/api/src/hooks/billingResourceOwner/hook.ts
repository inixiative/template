/**
 * @atlas
 * @kind hook
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:errors
 */
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import type { BillingResource } from '@template/db/generated/client/client';
import { castArray } from '@template/shared/utils/castArray';
import { CREATE_ACTIONS } from '#/hooks/shared/hookRows';
import { validateBillingResourceOwner } from '#/modules/billingResource/validations/validateBillingResourceOwner';

type BillingResourceRow = Partial<BillingResource>;

export const registerBillingResourceOwnerHook = () => {
  registerDbHook(
    'billingResourceOwner:create',
    'BillingResource',
    HookTiming.before,
    CREATE_ACTIONS,
    async ({ args }) => {
      const { data } = args as { data: BillingResourceRow | BillingResourceRow[] };
      await validateBillingResourceOwner(castArray(data));
    },
  );

  registerDbHook(
    'billingResourceOwner:upsert',
    'BillingResource',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) =>
      validateBillingResourceOwner([(args as { create: BillingResourceRow }).create]),
  );
};
