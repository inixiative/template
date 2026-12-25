/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
const ownerModelLabels: Record<string, string> = {
  User: 'Personal',
  Organization: 'Organization',
  Space: 'Space',
  OrganizationUser: 'Organization member',
  SpaceUser: 'Space member',
};

export const ownerModelLabel = (ownerModel?: string | null): string | null => {
  if (!ownerModel) return null;
  if (Object.hasOwn(ownerModelLabels, ownerModel)) {
    return ownerModelLabels[ownerModel] ?? ownerModel;
  }
  return ownerModel;
};
