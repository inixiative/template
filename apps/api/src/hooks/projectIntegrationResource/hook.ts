/**
 * @atlas
 * @kind hook
 * @partOf feature:integrations, feature:project
 * @uses infrastructure:prisma, primitive:errors
 */
import { HookTiming, registerDbHook } from '@template/db';
import type { ProjectIntegrationResource } from '@template/db/generated/client/client';
import { changedPairs, WRITE_ACTIONS } from '#/hooks/shared/hookRows';
import {
  type ProjectIntegrationResourceCheckRow,
  validateProjectIntegrationResources,
} from '#/modules/projectIntegrationResource/validations/validateProjectIntegrationResources';

export const registerProjectIntegrationResourceHook = () => {
  registerDbHook(
    'projectIntegrationResource:consistency',
    'ProjectIntegrationResource',
    HookTiming.after,
    WRITE_ACTIONS,
    async (options) => {
      const toValidate: ProjectIntegrationResourceCheckRow[] = [];

      for (const pair of changedPairs(options)) {
        const written = pair.result as ProjectIntegrationResource | undefined;
        if (!written || written.deletedAt !== null) continue;
        toValidate.push({
          projectId: written.projectId,
          integrationResourceId: written.integrationResourceId,
          projectIntegrationId: written.projectIntegrationId,
        });
      }

      await validateProjectIntegrationResources(toValidate);
    },
  );
};
