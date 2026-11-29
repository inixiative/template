/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import { castArray } from 'lodash-es';
import { CREATE_ACTIONS } from '#/hooks/shared/hookRows';
import {
  type IntegrationFamilyMemberRow,
  validateIntegrationFamilyOwner,
} from '#/modules/integrationFamily/validations/validateIntegrationFamilyOwner';

export const registerIntegrationFamilyOwnerHook = () => {
  registerDbHook(
    'integrationFamilyOwner:create',
    'Integration',
    HookTiming.before,
    CREATE_ACTIONS,
    async ({ args }) => {
      await validateIntegrationFamilyOwner(
        castArray(
          (args as { data: IntegrationFamilyMemberRow | IntegrationFamilyMemberRow[] }).data,
        ),
      );
    },
  );

  registerDbHook(
    'integrationFamilyOwner:upsert',
    'Integration',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) => {
      const { create } = args as { create?: IntegrationFamilyMemberRow };
      if (create) await validateIntegrationFamilyOwner([create]);
    },
  );
};
