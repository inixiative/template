/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { exactHttpOrigin } from '@template/shared/utils/exactHttpOrigin';
import { APP_ORIGIN, isAppPath } from '@template/shared/utils/isAppPath';
import { compact } from 'es-toolkit';

type AppUrlParams = Record<string, string>;

type RuntimeProcess = {
  env?: Record<string, string | undefined>;
  versions?: { bun?: string };
};

// why: read process via globalThis so Vite does not inject a node-polyfill shim into packages/shared.
const currentProcess = (): RuntimeProcess | undefined =>
  (globalThis as { process?: RuntimeProcess }).process;

const configuredBaseUrl = (
  serverKey: 'API_URL' | 'WEB_URL' | 'ADMIN_URL' | 'SUPERADMIN_URL',
  viteBuildValue: () => string | undefined,
): string | undefined => {
  const runtimeProcess = currentProcess();
  const value = runtimeProcess?.versions?.bun ? runtimeProcess.env?.[serverKey] : viteBuildValue();
  return value && exactHttpOrigin(value) ? value : undefined;
};

const buildAppUrl = (
  baseUrl: string | undefined,
  app: string,
  path?: string,
  params: AppUrlParams = {},
): string => {
  if (!baseUrl) throw new Error(`${app} URL is not configured`);
  if (path !== undefined && !isAppPath(path)) {
    throw new Error(`Expected an app path starting with /, received "${path}"`);
  }
  if (!path && Object.keys(params).length === 0) return baseUrl;
  const base = new URL(baseUrl);
  const parsedPath = path ? new URL(path, APP_ORIGIN) : undefined;
  const pathname = parsedPath
    ? `${base.pathname.replace(/\/$/, '')}${parsedPath.pathname}`
    : base.pathname;
  const url = new URL(
    `${pathname}${parsedPath?.search ?? ''}${parsedPath?.hash ?? ''}`,
    base.origin,
  );
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
};

const baseUrls = {
  get api(): string | undefined {
    return configuredBaseUrl('API_URL', () => import.meta.env.VITE_API_URL);
  },
  get web(): string | undefined {
    return configuredBaseUrl('WEB_URL', () => import.meta.env.VITE_WEB_URL);
  },
  get admin(): string | undefined {
    return configuredBaseUrl('ADMIN_URL', () => import.meta.env.VITE_ADMIN_URL);
  },
  get superadmin(): string | undefined {
    return configuredBaseUrl('SUPERADMIN_URL', () => import.meta.env.VITE_SUPERADMIN_URL);
  },
};

const frontendBaseUrls = (): string[] =>
  compact([baseUrls.web, baseUrls.admin, baseUrls.superadmin]);

export const appUrls = {
  baseUrls,
  frontendOrigins: (): string[] => compact(frontendBaseUrls().map(exactHttpOrigin)),
  primaryFrontend: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(frontendBaseUrls()[0], 'Frontend', path, params),
  api: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(baseUrls.api, 'API', path, params),
  web: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(baseUrls.web, 'Web', path, params),
  admin: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(baseUrls.admin, 'Admin', path, params),
  superadmin: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(baseUrls.superadmin, 'Superadmin', path, params),
};
