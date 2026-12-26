/**
 * @atlas
 * @kind service
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { type MeReadResponses, meRead } from '@template/sdk';
import { makeAuthenticatedApiFetch } from '@template/ui/lib/makeAuthenticatedApiFetch';
import { clearedEditorsState, prunedEditorsState } from '@template/ui/store/slices/editors';
import type { AppStore } from '@template/ui/store/types';
import { keyBy } from 'es-toolkit';

type _MeData = MeReadResponses[200]['data'];

export type FetchAndHydrateMeOptions = {
  /** Override `auth.spoofUserEmail` for this `/me` request; only committed if `/me` succeeds. */
  spoofUserEmail?: string | null;
  /** Force clearing editor drafts atomically when this hydration commits. */
  clearEditors?: boolean;
};

const membershipOwnerIdsOf = (auth: {
  organizations: Record<string, { id: string }> | null;
  organizationUsers: Record<string, { id: string }> | null;
  spaces: Record<string, { id: string }> | null;
  spaceUsers: Record<string, { id: string }> | null;
}): Set<string> => {
  const ids = new Set<string>();
  for (const id of Object.keys(auth.organizations ?? {})) ids.add(id);
  for (const id of Object.keys(auth.spaces ?? {})) ids.add(id);
  for (const membership of Object.values(auth.organizationUsers ?? {})) ids.add(membership.id);
  for (const membership of Object.values(auth.spaceUsers ?? {})) ids.add(membership.id);
  return ids;
};

export const fetchAndHydrateMe = async (
  set: (
    partial: AppStore | Partial<AppStore> | ((state: AppStore) => AppStore | Partial<AppStore>),
  ) => void,
  get: () => AppStore,
  options?: FetchAndHydrateMeOptions,
) => {
  const nextSpoofUserEmail =
    options && 'spoofUserEmail' in options
      ? (options.spoofUserEmail ?? null)
      : get().auth.spoofUserEmail;

  const { data, response } = await makeAuthenticatedApiFetch(
    (requestOptions) => meRead({ ...requestOptions, throwOnError: true }),
    { spoofUserEmail: nextSpoofUserEmail },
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

  set((state) => {
    const identityChanged =
      Boolean(options?.clearEditors) ||
      (state.auth.user !== null && state.auth.user.id !== user.id) ||
      state.auth.spoofUserEmail !== nextSpoofUserEmail;

    let nextEditors: AppStore['editors'] | null = null;
    if (identityChanged) {
      nextEditors = clearedEditorsState(state.editors);
    } else if (user.platformRole !== 'superadmin') {
      const previousOwnerIds = membershipOwnerIdsOf(state.auth);
      const currentOwnerIds = membershipOwnerIdsOf({
        organizations: organizationsDict,
        organizationUsers: organizationUsersDict,
        spaces: spacesDict,
        spaceUsers: spaceUsersDict,
      });
      const revokedOwnerIds = new Set<string>();
      for (const id of previousOwnerIds) {
        if (!currentOwnerIds.has(id)) revokedOwnerIds.add(id);
      }
      nextEditors = prunedEditorsState(state.editors, revokedOwnerIds);
    }

    return {
      auth: {
        ...state.auth,
        user,
        organizations: organizationsDict,
        organizationUsers: organizationUsersDict,
        spaces: spacesDict,
        spaceUsers: spaceUsersDict,
        spoofUserEmail: nextSpoofUserEmail,
        spoofingUserEmail: spoofingEmail && spoofedEmail ? spoofingEmail : null,
        twoFactorAction: twoFactorAction ?? null,
        isAuthenticated: true,
        isInitialized: true,
      },
      ...(nextEditors ? { editors: nextEditors } : {}),
    };
  });

  await get().permissions.installPermissionsForUser(userData);
  return user;
};
