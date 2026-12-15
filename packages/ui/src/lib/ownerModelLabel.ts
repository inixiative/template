/**
 * @atlas
 * @kind helper
 * @partOf primitive:ui
 * @uses none
 */
const ownerModelLabels: Record<string, string> = {
  User: 'Personal',
  Organization: 'Organization',
  Space: 'Space',
  OrganizationUser: 'Member',
  SpaceUser: 'Member',
};

export const ownerModelLabel = (ownerModel?: string | null): string | null => {
  if (!ownerModel) return null;
  return ownerModelLabels[ownerModel] ?? ownerModel;
};
