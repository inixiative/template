/**
 * @atlas
 * @kind registry
 * @partOf feature:files, primitive:shared
 * @uses none
 */
import type { ResourceBindingTargetModel } from '@template/db/generated/client/enums';
import type { ArtifactKind } from '@template/shared/artifact';

export type ResourceBindingType = {
  /** One not-deleted binding per target; a second one collides, whoever owns it. Written to `ResourceBinding.isUnique`. */
  readonly isUnique: boolean;
  readonly allowUrl: boolean;
  /** What the bound file must be when it is bound. A public one is also readable by anyone. */
  readonly artifact: {
    readonly kinds: readonly ArtifactKind[];
    readonly readAccess?: 'public';
    readonly contentTypePrefix?: string;
  };
};

const publicImage: ResourceBindingType = {
  isUnique: true,
  allowUrl: true,
  artifact: { kinds: ['file'], readAccess: 'public', contentTypePrefix: 'image/' },
};

/** Every model a resource binds to, and the binding types it supports. */
export const RESOURCE_BINDING_TYPES: Partial<
  Record<ResourceBindingTargetModel, Record<string, ResourceBindingType>>
> = {
  User: { avatar: publicImage },
  OrganizationUser: { avatar: publicImage },
  Organization: { logo: publicImage, banner: publicImage },
  Space: { logo: publicImage, banner: publicImage },
  SpaceUser: { avatar: publicImage },

  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific models and binding types below
  // ==========================================================================
};

export const resourceBindingTypeEntries = (
  Object.entries(RESOURCE_BINDING_TYPES) as [
    ResourceBindingTargetModel,
    Record<string, ResourceBindingType>,
  ][]
).flatMap(([targetModel, types]) =>
  Object.entries(types).map(([bindingType, type]) => ({ targetModel, bindingType, type })),
);

export const resourceBindingType = (
  targetModel?: string | null,
  bindingType?: string | null,
): ResourceBindingType | undefined =>
  resourceBindingTypeEntries.find(
    (entry) => entry.targetModel === targetModel && entry.bindingType === bindingType,
  )?.type;
