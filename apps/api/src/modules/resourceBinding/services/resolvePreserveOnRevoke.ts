/**
 * @atlas
 * @kind service
 * @partOf feature:files, feature:setting
 * @uses infrastructure:prisma, primitive:caching
 */
import { cacheKey, db, fetchThroughCache } from '@template/db';
import type { Prisma, ResourceBinding, Setting } from '@template/db/generated/client/client';
import type { SettingResourceModel } from '@template/db/generated/client/enums';
import { preserveOnRevoke as preserveOnRevokeSetting } from '@template/shared/settings/pieces/artifacts';
import { artifactOwner, type OwnedArtifact } from '#/modules/artifact/services/artifactOwner';

export type ResolvedPreservePolicy = 'preserve' | 'none';

const ARTIFACTS_PRESERVE_ON_REVOKE_KEY = 'artifacts.preserveOnRevoke';

const settingLookupForOwner = (
  owner: OwnedArtifact,
): { where: Prisma.SettingWhereInput; cacheResourceId: string | null } => {
  switch (owner.ownerModel) {
    case 'User':
      return {
        where: { resourceModel: 'User', resourceUserId: owner.userId! },
        cacheResourceId: owner.userId!,
      };
    case 'Organization':
      return {
        where: { resourceModel: 'Organization', resourceOrganizationId: owner.organizationId! },
        cacheResourceId: owner.organizationId!,
      };
    case 'Space':
      return {
        where: {
          resourceModel: 'Space',
          resourceOrganizationId: owner.organizationId!,
          resourceSpaceId: owner.spaceId!,
        },
        cacheResourceId: owner.spaceId!,
      };
    case 'OrganizationUser':
      return {
        where: {
          resourceModel: 'OrganizationUser',
          resourceOrganizationId: owner.organizationId!,
          resourceUserId: owner.userId!,
        },
        cacheResourceId: null,
      };
    case 'SpaceUser':
      return {
        where: {
          resourceModel: 'SpaceUser',
          resourceOrganizationId: owner.organizationId!,
          resourceSpaceId: owner.spaceId!,
          resourceUserId: owner.userId!,
        },
        cacheResourceId: null,
      };
  }
};

const fetchOwnerPreserveSetting = async (owner: OwnedArtifact): Promise<ResolvedPreservePolicy> => {
  const { where, cacheResourceId } = settingLookupForOwner(owner);
  let row: Setting | null | undefined;

  if (cacheResourceId) {
    // Matches `cacheKeysByModel.Setting` (`{ resourceModel, resourceId }` where `resourceId` is the UUID).
    const rows = await fetchThroughCache<Setting[]>(
      cacheKey('setting', {
        resourceModel: owner.ownerModel as SettingResourceModel,
        resourceId: cacheResourceId,
      }),
      () => db.setting.findMany({ where, orderBy: { key: 'asc' } }),
    );
    row = rows.find((item) => item.key === ARTIFACTS_PRESERVE_ON_REVOKE_KEY && !item.disabled);
  } else {
    // OrganizationUser / SpaceUser bindings carry composite owner keys rather than the seat row UUID,
    // so query directly instead of caching under an uninvalidated composite key.
    row = await db.setting.findFirst({
      where: { ...where, key: ARTIFACTS_PRESERVE_ON_REVOKE_KEY, disabled: false },
    });
  }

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
