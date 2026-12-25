/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations
 * @uses infrastructure:prisma, primitive:errors
 */
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { CREATE_ACTIONS } from '#/hooks/shared/hookRows';
import {
  type IntegrationFamilyMemberRow,
  validateIntegrationFamilyMembership,
} from '#/modules/integrationFamily/validations/validateIntegrationFamilyMembership';

export const registerIntegrationFamilyMembershipHook = () => {
  registerDbHook(
    'integrationFamilyMembership:create',
    'Integration',
    HookTiming.before,
    CREATE_ACTIONS,
    async ({ args }) => {
      await validateIntegrationFamilyMembership(
        castArray(
          (args as { data: IntegrationFamilyMemberRow | IntegrationFamilyMemberRow[] }).data,
        ),
      );
    },
  );

  registerDbHook(
    'integrationFamilyMembership:upsert',
    'Integration',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) => {
      const { create } = args as { create?: IntegrationFamilyMemberRow };
      if (create) await validateIntegrationFamilyMembership([create]);
    },
  );
};
