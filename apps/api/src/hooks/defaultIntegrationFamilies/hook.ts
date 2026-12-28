/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations
 * @uses infrastructure:prisma
 */

import {
  DbAction,
  db,
  type HookOptions,
  HookTiming,
  polymorphicArmColumnValues,
  registerDbHook,
} from '@template/db';
import { IntegrationOwnerModel } from '@template/db/generated/client/enums';
import { DEFAULT_INTEGRATION_FAMILIES } from '@template/shared/integrations/defaultIntegrationFamilies';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { CREATE_ACTIONS, changedPairs } from '#/hooks/shared/hookRows';

export const registerDefaultIntegrationFamiliesHook = () => {
  for (const ownerModel of Object.values(IntegrationOwnerModel)) {
    registerDbHook(
      `defaultIntegrationFamilies:${ownerModel}`,
      ownerModel,
      HookTiming.after,
      [...CREATE_ACTIONS, DbAction.upsert],
      async (options: HookOptions) => {
        if (!DEFAULT_INTEGRATION_FAMILIES.length) return;
        const owners = changedPairs(options).flatMap(({ result, previous }) =>
          result && !previous ? [result] : [],
        );
        if (!owners.length) return;
        await db.integrationFamily.createManyAndReturn({
          data: owners.flatMap((owner) =>
            DEFAULT_INTEGRATION_FAMILIES.map((key) => ({
              key,
              name: integrationFamilyName(key),
              ownerModel,
              ...polymorphicArmColumnValues('IntegrationFamily', 'ownerModel', ownerModel, owner),
            })),
          ),
        });
      },
    );
  }
};
