/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { redirect } from '@tanstack/react-router';
import { AUTH_PATHS } from '@template/shared/auth/authPaths';
import { isAppPath } from '@template/shared/utils/isAppPath';
import { currentLocation, currentPath } from '@template/ui/lib/currentLocation';
import {
  buildPathWithSearch,
  pickSearchParams,
  searchParamValue,
} from '@template/ui/lib/searchParams';
import type { AppStore } from '@template/ui/store/types';

export const FROM_VERIFICATION_LINK = 'verificationLink';
export const PRESERVED_REDIRECT_PARAMS = ['org', 'space', 'spoof', 'flow'] as const;

const NON_RETURN_AUTH_PATHS = Object.values(AUTH_PATHS);

const withCurrentFlow = (to: string): string => {
  const flow = searchParamValue(currentLocation().search, 'flow');
  if (!flow) return to;
  const parsed = new URL(to, 'http://localhost');
  if (parsed.searchParams.has('flow')) return to;
  parsed.searchParams.set('flow', flow);
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
};

type BeforeLoadContext = {
  location: {
    pathname: string;
    search: Record<string, unknown>;
    hash?: string;
  };
};

export const safeInternalRedirect = (
  value: string | undefined,
  fallback = '/dashboard',
): string => {
  if (!value || !isAppPath(value)) return fallback;
  const parsed = new URL(value, 'http://localhost');
  if (
    NON_RETURN_AUTH_PATHS.some(
      (path) => parsed.pathname === path || parsed.pathname.startsWith(`${path}/`),
    )
  ) {
    return fallback;
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
};

export const emailVerificationCallbackURL = (): string => {
  const search = pickSearchParams(currentLocation().search, ['redirectTo']);
  // The auth guard can nest the whole original URL here. Keep query data and fragments out of email.
  if (search?.redirectTo) {
    search.redirectTo = new URL(
      safeInternalRedirect(search.redirectTo),
      window.location.origin,
    ).pathname;
  }
  return new URL(
    buildPathWithSearch(AUTH_PATHS.login, { ...search, from: FROM_VERIFICATION_LINK }),
    window.location.origin,
  ).href;
};

export const redirectPreservingContext = (context: BeforeLoadContext, to: string): never => {
  const preserved = pickSearchParams(context.location.search, PRESERVED_REDIRECT_PARAMS);
  throw redirect({ to, search: preserved });
};

const navigateToAuth = (
  path: typeof AUTH_PATHS.login | typeof AUTH_PATHS.signUp | typeof AUTH_PATHS.forgotPassword,
  currentAppStore: () => AppStore,
  carryRedirectTo?: boolean,
) => {
  const carriedSearch = carryRedirectTo
    ? pickSearchParams(currentLocation().search, ['redirectTo'])
    : { redirectTo: currentPath() };
  const query = new URLSearchParams(carriedSearch).toString();
  currentAppStore().navigation.navigateKeepingSearchParams(
    query ? `${path}?${query}` : path,
    'context',
  );
};

export const navigateToLogin = (currentAppStore: () => AppStore, carryRedirectTo?: boolean) =>
  navigateToAuth(AUTH_PATHS.login, currentAppStore, carryRedirectTo);

export const navigateToSignUp = (currentAppStore: () => AppStore, carryRedirectTo?: boolean) =>
  navigateToAuth(AUTH_PATHS.signUp, currentAppStore, carryRedirectTo);

export const navigateToForgotPassword = (
  currentAppStore: () => AppStore,
  carryRedirectTo?: boolean,
) => navigateToAuth(AUTH_PATHS.forgotPassword, currentAppStore, carryRedirectTo);

export const navigateToTwoFactorReverify = (currentAppStore: () => AppStore): void => {
  if (currentLocation().pathname === AUTH_PATHS.twoFactor) return;
  const redirectTo = currentPath();
  const params = new URLSearchParams({ mode: 'reverify', redirectTo });
  currentAppStore().navigation.navigateKeepingSearchParams(
    `${AUTH_PATHS.twoFactor}?${params.toString()}`,
    'context',
  );
};

export const redirectAfterLogin = (
  currentAppStore: () => AppStore,
  redirectTo?: string,
  preserveParams: 'all' | 'context' | 'spoof' = 'context',
): void => {
  const store = currentAppStore();
  const target = withCurrentFlow(safeInternalRedirect(redirectTo));

  switch (store.auth.twoFactorAction) {
    case 'enroll':
    case 'verify': {
      const params = new URLSearchParams({ redirectTo: target });
      store.navigation.navigateKeepingSearchParams(
        withCurrentFlow(`${AUTH_PATHS.twoFactor}?${params.toString()}`),
        preserveParams,
      );
      return;
    }
    case null:
      store.navigation.navigateKeepingSearchParams(target, preserveParams);
      return;
    default: {
      const exhaustive: never = store.auth.twoFactorAction;
      void exhaustive;
    }
  }
};

export const redirectAfterTwoFactor = (
  currentAppStore: () => AppStore,
  redirectTo?: string,
): void => {
  currentAppStore().navigation.navigateKeepingSearchParams(
    withCurrentFlow(safeInternalRedirect(redirectTo)),
    'context',
  );
};
