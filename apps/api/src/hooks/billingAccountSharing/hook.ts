/**
 * @atlas
 * @kind hook
 * @partOf feature:billing, feature:setting
 * @uses infrastructure:prisma
 */
import { DbAction, db, HookTiming, registerDbHook } from '@template/db';
import type { BillingAccount, Setting } from '@template/db/generated/client/client';
import { BillingAccountSharing } from '@template/db/generated/client/enums';
import { uniqMap } from '@template/shared/utils/uniqMap';
import {
  ALL_MUTATION_ACTIONS,
  CREATE_ACTIONS,
  changedPairs,
  type HookRow,
  rowsBeingWritten,
  UPDATE_AND_UPSERT_ACTIONS,
  updateDataBeingWritten,
} from '#/hooks/shared/hookRows';
import {
  type BillingOwner,
  billingOwnerWhere,
} from '#/modules/billingAccount/lib/billingOwnerWhere';
import { withBillingOwnerLock } from '#/modules/billingAccount/lib/withBillingOwnerLock';
import {
  resolveIsShared,
  SHARE_BILLING_ACCOUNTS_WITH_MEMBERS,
} from '#/modules/billingAccount/services/resolveIsShared';

const setIsShared = async (row: HookRow): Promise<void> => {
  const { sharing = BillingAccountSharing.inherit } = row as Partial<BillingAccount>;
  row.isShared = await resolveIsShared(row as BillingOwner, sharing);
};

export const registerBillingAccountSharingHook = () => {
  registerDbHook(
    'billingAccountSharing:create',
    'BillingAccount',
    HookTiming.before,
    CREATE_ACTIONS,
    async (options) => {
      for (const row of rowsBeingWritten(options)) await setIsShared(row);
    },
  );

  registerDbHook(
    'billingAccountSharing:upsert',
    'BillingAccount',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) => setIsShared((args as { create: HookRow }).create),
  );

  registerDbHook(
    'billingAccountSharing:update',
    'BillingAccount',
    HookTiming.before,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options) => {
      const patch = updateDataBeingWritten(options);
      const sharing = patch?.sharing as BillingAccountSharing | undefined;
      if (!patch || !sharing) return;

      const resolved = await Promise.all(
        changedPairs(options).map(({ previous }) =>
          resolveIsShared(previous as BillingOwner, sharing),
        ),
      );
      const [isShared, ...others] = uniqMap(resolved, (value) => value);
      if (others.length)
        throw new Error('One `sharing` update cannot span accounts that resolve it differently');
      patch.isShared = isShared;
    },
  );

  registerDbHook<Setting>(
    'billingAccountSharing:setting',
    'Setting',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options) => {
      for (const { result, previous } of changedPairs(options)) {
        const setting = (result ?? previous) as Setting;
        if (setting.key !== SHARE_BILLING_ACCOUNTS_WITH_MEMBERS) continue;

        const owner = {
          ownerModel: setting.resourceModel,
          userId: null,
          organizationId: setting.resourceOrganizationId,
          spaceId: setting.resourceSpaceId,
        } as BillingOwner;
        await withBillingOwnerLock(owner, async () =>
          db.billingAccount.updateManyAndReturn({
            where: { ...billingOwnerWhere(owner), sharing: BillingAccountSharing.inherit },
            data: { isShared: await resolveIsShared(owner, BillingAccountSharing.inherit) },
          }),
        );
      }
    },
  );
};
