/**
 * @atlas
 * @kind hook
 * @partOf feature:billing, feature:setting
 * @uses infrastructure:prisma, primitive:jobs
 */
import { db, HookTiming, registerDbHook } from '@template/db';
import type { Setting } from '@template/db/generated/client/client';
import { ALL_MUTATION_ACTIONS, changedPairs } from '#/hooks/shared/hookRows';
import { enqueueJob } from '#/jobs/enqueue';
import { ALLOW_BILLING_SETTING_KEYS } from '#/modules/billingAccount/services/isBillingOwnerAllowed';

export const registerDisallowedBillingResourcesHook = () => {
  registerDbHook(
    'disallowedBillingResources:setting',
    'Setting',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options) => {
      for (const { result, previous } of changedPairs(options)) {
        const { key, ...setting } = (result ?? previous) as Setting;
        if (!ALLOW_BILLING_SETTING_KEYS.includes(key)) continue;

        db.onCommit(async () => {
          await enqueueJob('deleteDisallowedBillingResources', {
            organizationId: setting.resourceOrganizationId as string,
            spaceId: setting.resourceSpaceId,
            userId: setting.resourceUserId,
          });
        });
      }
    },
  );
};
