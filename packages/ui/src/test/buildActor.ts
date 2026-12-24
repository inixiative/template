/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { MeReadResponse } from '@template/sdk';
import { buildUserProfile } from '@template/ui/test/buildUserProfile';

export const buildActor = async () => {
  const me: MeReadResponse['data'] = {
    ...(await buildUserProfile('Current actor')),
    organizations: [],
    organizationUsers: [],
    spaceUsers: [],
    spaces: [],
    twoFactorAction: null,
  };
  return { me };
};
