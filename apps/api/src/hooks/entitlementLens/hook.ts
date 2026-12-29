/**
 * @atlas
 * @kind hook
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { validateEntitlementLens } from '#/lib/permissions/validateEntitlementLens';

export const registerValidateEntitlementLensHook = () => {
  registerDbHook(
    'entitlementLens',
    'Entitlement',
    HookTiming.before,
    [DbAction.create, DbAction.createManyAndReturn],
    async ({ args }) => {
      for (const row of castArray(args.data)) validateEntitlementLens(row);
    },
  );

  registerDbHook(
    'entitlementLens:upsert',
    'Entitlement',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) => validateEntitlementLens(args.create),
  );
};
