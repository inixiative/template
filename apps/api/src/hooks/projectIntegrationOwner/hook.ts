/**
 * @atlas
 * @kind hook
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import { DbAction, HookTiming, registerDbHook } from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { CREATE_ACTIONS } from '#/hooks/shared/hookRows';
import {
  type ProjectIntegrationCreateRow,
  validateProjectIntegrationOwner,
} from '#/modules/projectIntegration/validations/validateProjectIntegrationOwner';

export const registerProjectIntegrationOwnerHook = () => {
  registerDbHook(
    'projectIntegrationOwner:create',
    'ProjectIntegration',
    HookTiming.before,
    CREATE_ACTIONS,
    async ({ args }) => {
      await validateProjectIntegrationOwner(
        castArray(
          (args as { data: ProjectIntegrationCreateRow | ProjectIntegrationCreateRow[] }).data,
        ),
      );
    },
  );

  registerDbHook(
    'projectIntegrationOwner:upsert',
    'ProjectIntegration',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args }) => {
      const { create } = args as { create?: ProjectIntegrationCreateRow };
      if (create) await validateProjectIntegrationOwner([create]);
    },
  );
};
