/**
 * @atlas
 * @kind type
 * @partOf primitive:requestContext
 * @uses infrastructure:prisma
 */
import type {
  OrganizationUserWithEntitlements,
  SpaceUserWithEntitlements,
  WithTargetEntitlements,
} from '@template/db';
import type {
  Integration,
  Organization,
  OrganizationUser,
  Space,
  Token,
  User,
} from '@template/db/generated/client/client';

export type IntegrationWithRelations = WithTargetEntitlements<Integration> & {
  organizationUser?: OrganizationUserWithEntitlements | null;
  spaceUser?: SpaceUserWithEntitlements | null;
};

export type TokenWithRelations = WithTargetEntitlements<Token> & {
  user: User | null;
  organization: Organization | null;
  organizationUser:
    | (OrganizationUserWithEntitlements & { organization: Organization; user: User })
    | null;
  space: Space | null;
  spaceUser:
    | (SpaceUserWithEntitlements & {
        organization: Organization;
        organizationUser: OrganizationUser;
        space: Space;
        user: User;
      })
    | null;
  integration: IntegrationWithRelations | null;
};
