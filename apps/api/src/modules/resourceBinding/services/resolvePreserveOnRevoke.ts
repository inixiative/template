/**
 * @atlas
 * @kind service
 * @partOf feature:files, feature:setting
 * @uses infrastructure:prisma, primitive:caching
 */
import { cacheKey, db, fetchThroughCache, polymorphicArmKeys } from '@template/db';
import type { ResourceBinding, Setting } from '@template/db/generated/client/client';
import type { SettingResourceModel } from '@template/db/generated/client/enums';
import { preserveOnRevoke as preserveOnRevokeSetting } from '@template/shared/settings/pieces/artifacts';
import { artifactOwner, type OwnedArtifact } from '#/modules/artifact/services/artifactOwner';

export type ResolvedPreservePolicy = 'preserve' | 'none';

const ARTIFACTS_PRESERVE_ON_REVOKE_KEY = 'artifacts.preserveOnRevoke';

const fetchOwnerPreserveSetting = async (owner: OwnedArtifact): Promise<ResolvedPreservePolicy> => {
  const { ownerModel, ownerId } = artifactOwner(owner);
  const resourceModel = ownerModel as SettingResourceModel;
  const targetFks = polymorphicArmKeys('Setting', 'resourceModel', resourceModel, {
    ...owner,
    id: ownerId,
  });

  const rows = await fetchThroughCache<Setting[]>(
    cacheKey('setting', { resourceModel, resourceId: ownerId }),
    () =>
      db.setting.findMany({
        where: { resourceModel, ...targetFks },
        orderBy: { key: 'asc' },
      }),
  );

  const row = rows.find((item) => item.key === ARTIFACTS_PRESERVE_ON_REVOKE_KEY && !item.disabled);
  const value = row?.valueText ?? preserveOnRevokeSetting.defaultValue;
  return value === 'none' ? 'none' : 'preserve';
};

export const resolvePreserveOnRevokeMap = async (
  bindings: ResourceBinding[],
): Promise<Map<string, ResolvedPreservePolicy>> => {
  const settingByOwner = new Map<string, Promise<ResolvedPreservePolicy>>();
  const result = new Map<string, ResolvedPreservePolicy>();

  await Promise.all(
    bindings.map(async (binding) => {
      if (binding.preserveOnRevoke !== 'inherit') {
        result.set(binding.id, binding.preserveOnRevoke);
        return;
      }
      const { ownerModel, ownerId } = artifactOwner(binding);
      const key = `${ownerModel}:${ownerId}`;
      let pending = settingByOwner.get(key);
      if (!pending) {
        pending = fetchOwnerPreserveSetting(binding);
        settingByOwner.set(key, pending);
      }
      result.set(binding.id, await pending);
    }),
  );

  return result;
};
