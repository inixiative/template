/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { isAppPath } from '@template/shared/utils/isAppPath';

export type AppUrlParams = Record<string, string>;

type RuntimeProcess = {
  env?: Record<string, string | undefined>;
  versions?: { bun?: string };
};

// why: read process via globalThis so Vite does not inject a node-polyfill shim into packages/shared.
const runtimeProcess = (): RuntimeProcess | undefined =>
  (globalThis as { process?: RuntimeProcess }).process;

const readEnvUrl = (
  serverKey: 'API_URL' | 'WEB_URL' | 'ADMIN_URL' | 'SUPERADMIN_URL',
  viteKey: 'VITE_API_URL' | 'VITE_WEB_URL' | 'VITE_ADMIN_URL' | 'VITE_SUPERADMIN_URL',
  viteStatic: () => string | undefined,
): string | undefined => {
  const proc = runtimeProcess();
  if (proc?.versions?.bun) {
    return proc.env?.[serverKey] || proc.env?.[viteKey] || undefined;
  }
  const viteValue = typeof import.meta.env === 'object' ? viteStatic() : undefined;
  return proc?.env?.[serverKey] || proc?.env?.[viteKey] || viteValue || undefined;
};

const buildAppUrl = (
  origin: string | undefined,
  app: string,
  path?: string,
  params: AppUrlParams = {},
): string => {
  if (!origin) throw new Error(`${app} URL is not configured`);
  if (path !== undefined && !isAppPath(path)) {
    throw new Error(`Expected an app path starting with /, received "${path}"`);
  }
  if (!path && Object.keys(params).length === 0) return origin;
  const url = new URL(path ?? '', origin);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
};

const origins = {
  get api(): string | undefined {
    return readEnvUrl('API_URL', 'VITE_API_URL', () => import.meta.env.VITE_API_URL);
  },
  get web(): string | undefined {
    return readEnvUrl('WEB_URL', 'VITE_WEB_URL', () => import.meta.env.VITE_WEB_URL);
  },
  get admin(): string | undefined {
    return readEnvUrl('ADMIN_URL', 'VITE_ADMIN_URL', () => import.meta.env.VITE_ADMIN_URL);
  },
  get superadmin(): string | undefined {
    return readEnvUrl(
      'SUPERADMIN_URL',
      'VITE_SUPERADMIN_URL',
      () => import.meta.env.VITE_SUPERADMIN_URL,
    );
  },
};

export const appUrls = {
  origins,
  frontendOrigins: (): string[] =>
    [origins.web, origins.admin, origins.superadmin].filter((value): value is string =>
      Boolean(value),
    ),
  api: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(origins.api, 'API', path, params),
  web: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(origins.web, 'Web', path, params),
  admin: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(origins.admin, 'Admin', path, params),
  superadmin: (path?: string, params?: AppUrlParams): string =>
    buildAppUrl(origins.superadmin, 'Superadmin', path, params),
};
