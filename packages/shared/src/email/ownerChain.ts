/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { EmailOwnerModel } from '@template/db/generated/client/enums';

export const EMAIL_OWNER_MODELS: readonly EmailOwnerModel[] = Object.values(EmailOwnerModel);

export const parentEmailOwner = (owner: EmailOwnerModel): EmailOwnerModel | null => {
  switch (owner) {
    case 'SpaceUser':
      return 'OrganizationUser';
    case 'OrganizationUser':
      return 'User';
    case 'User':
      return 'default';
    case 'Space':
      return 'Organization';
    case 'Organization':
    case 'admin':
      return 'default';
    case 'default':
      return null;
  }
};

export const emailOwnerCascade = (owner: EmailOwnerModel): EmailOwnerModel[] => {
  const chain: EmailOwnerModel[] = [owner];
  for (let parent = parentEmailOwner(owner); parent; parent = parentEmailOwner(parent)) {
    chain.push(parent);
  }
  return chain;
};

export const emailTierRequiresInheritToSpaces = (
  parentTier: EmailOwnerModel,
  childTier: EmailOwnerModel,
): boolean => parentTier === 'Organization' && childTier === 'Space';

export const emailOwnerHasOptionalChildInheritance = (ownerModel: EmailOwnerModel): boolean =>
  EMAIL_OWNER_MODELS.some((tier) => emailTierRequiresInheritToSpaces(ownerModel, tier));
