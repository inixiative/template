/**
 * @atlas
 * @kind service
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type MeReadResponses, meRead } from '@template/sdk';
import { makeAuthenticatedApiFetch } from '@template/ui/lib/makeAuthenticatedApiFetch';
import type { AppStore } from '@template/ui/store/types';
import { keyBy } from 'es-toolkit';

type _MeData = MeReadResponses[200]['data'];

export const fetchAndHydrateMe = async (
  set: (
    partial: AppStore | Partial<AppStore> | ((state: AppStore) => AppStore | Partial<AppStore>),
  ) => void,
  get: () => AppStore,
) => {
  const spoofUserEmail = get().auth.spoofUserEmail;
  const { data, response } = await makeAuthenticatedApiFetch(
    (requestOptions) => meRead({ ...requestOptions, throwOnError: true }),
    { spoofUserEmail },
  )();
  if (!data) {
    throw new Error('Failed to hydrate user');
  }
  const userData = data;

  const spoofingEmail = response.headers.get('x-spoofing-user-email');
  const spoofedEmail = response.headers.get('x-spoofed-user-email');

  const { organizationUsers, organizations, spaceUsers, spaces, twoFactorAction, ...user } =
    userData;
  const organizationsDict = keyBy(organizations || [], (item) => item.id);
  const organizationUsersDict = keyBy(organizationUsers || [], (item) => item.organizationId);
  const spacesDict = keyBy(spaces || [], (item) => item.id);
  const spaceUsersDict = keyBy(spaceUsers || [], (item) => item.spaceId);

  set((state) => ({
    auth: {
      ...state.auth,
      user,
      organizations: organizationsDict,
      organizationUsers: organizationUsersDict,
      spaces: spacesDict,
      spaceUsers: spaceUsersDict,
      spoofingUserEmail: spoofingEmail && spoofedEmail ? spoofingEmail : null,
      twoFactorAction: twoFactorAction ?? null,
      isAuthenticated: true,
      isInitialized: true,
    },
  }));

  await get().permissions.installPermissionsForUser(userData);
  return user;
};
