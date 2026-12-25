/**
 * @atlas
 * @kind hook
 * @partOf feature:billing
 * @uses infrastructure:prisma, primitive:errors
 */
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { CREATE_ACTIONS } from '#/hooks/shared/hookRows';
import {
  type BillingResourceCreateRow,
  validateBillingResourceOwner,
} from '#/modules/billingResource/validations/validateBillingResourceOwner';

export const registerBillingResourceOwnerHook = () => {
  registerDbHook(
    'billingResourceOwner:create',
    'BillingResource',
    HookTiming.before,
    CREATE_ACTIONS,
    async ({ args }) => {
      const { data } = args as { data: BillingResourceCreateRow | BillingResourceCreateRow[] };
      await validateBillingResourceOwner(castArray(data));
    },
  );

  registerDbHook(
    'billingResourceOwner:upsert',
    'BillingResource',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) =>
      validateBillingResourceOwner([(args as { create: BillingResourceCreateRow }).create]),
  );
};
