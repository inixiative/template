/**
 * @atlas
 * @kind hook
 * @partOf feature:project
 * @uses infrastructure:prisma
 */
import { type HookOptions, HookTiming, registerDbHook } from '@template/db';
import type { ProjectIntegration } from '@template/db/generated/client/client';
import { changedPairs, UPDATE_AND_UPSERT_ACTIONS } from '#/hooks/shared/hookRows';
import { runAfterReviveCascade } from '#/hooks/softDeleteCascade/reviveCascade';
import { tombstoneRevivedLinksOnTakenProjects } from '#/modules/projectIntegration/services/tombstoneRevivedLinksOnTakenProjects';

export const registerOnePerProjectLinkOnReviveHook = () => {
  registerDbHook(
    'onePerProjectLinkOnRevive',
    'ProjectIntegration',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options: HookOptions) => {
      const revived = changedPairs(options).flatMap(({ result, previous }) =>
        result && previous?.deletedAt != null && result.deletedAt == null
          ? [result as ProjectIntegration]
          : [],
      );
      if (revived.length)
        await runAfterReviveCascade(() => tombstoneRevivedLinksOnTakenProjects(revived));
    },
  );
};
