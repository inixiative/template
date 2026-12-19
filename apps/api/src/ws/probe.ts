/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { WS_CHANNELS } from '@template/shared/ws';
import { app } from '#/app';
import type { ResolvedOperation } from '#/lib/openapi/resolveOperation';
import { AUTH_PROBE_HEADER, AUTH_PROBE_SECRET, SYSTEM_PROBE_SECRET } from '#/lib/utils/authProbe';
import type { AppEnv } from '#/types/appEnv';
import { resolveOperationRoute } from '#/ws/operationRoute';
import { type RouteAccess, routeAccessOf } from '#/ws/routeAccess';

export type WSHeaders = Record<string, string>;

// Only credential headers may cross into internal requests; a client must never smuggle x-auth-probe.
const ALLOWED_HEADERS = new Set(['authorization', 'x-spoof-user-email']);

export const sanitizeWSHeaders = (headers: unknown): WSHeaders => {
  if (typeof headers !== 'object' || headers === null) return {};
  const out: WSHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    const name = key.toLowerCase();
    if (ALLOWED_HEADERS.has(name) && typeof value === 'string') out[name] = value;
  }
  return out;
};

export type IdentityResolution =
  | { status: 'resolved'; model: 'User' | 'Token'; userId: string | null; email: string | null }
  | { status: 'anonymous' }
  | { status: 'retryable' };

type Identified = {
  data?: {
    model: 'User' | 'Token';
    record: { id: string; email?: string; ownerModel?: string; userId?: string | null };
  };
};

const meOf = ({ model, record }: NonNullable<Identified['data']>): string | null => {
  if (model === 'User') return record.id;
  return record.ownerModel === 'User' ? (record.userId ?? null) : null;
};

export const resolveIdentity = async (headers: WSHeaders): Promise<IdentityResolution> => {
  if (!headers.authorization) return { status: 'anonymous' };
  const res = await app.request('/api/v1/identify', { headers });
  const access = routeAccessOf(res.status);
  if (access === 'retryable') return { status: 'retryable' };
  if (access === 'rejected') return { status: 'anonymous' };
  const { data } = (await res.json()) as Identified;
  if (!data) return { status: 'anonymous' };
  const isUser = data.model === 'User';
  return {
    status: 'resolved',
    model: data.model,
    userId: meOf(data),
    email: isUser ? (data.record.email ?? null) : null,
  };
};

export const probeRouteAccess = async (
  route: ResolvedOperation | null,
  headers: WSHeaders,
  secret: string,
  bindings?: AppEnv['Bindings'],
): Promise<RouteAccess> => {
  if (!route) return 'rejected';
  const res = await app.request(
    route.path,
    {
      method: route.method,
      headers: { ...headers, [AUTH_PROBE_HEADER]: secret },
    },
    bindings,
  );
  return routeAccessOf(res.status);
};

const resolveChannelRoute = async (channel: string): Promise<ResolvedOperation | null> => {
  const route = await resolveOperationRoute(channel);
  return route && Object.hasOwn(WS_CHANNELS, route.operationId) ? route : null;
};

export const probeChannelAccess = async (
  headers: WSHeaders,
  channel: string,
): Promise<RouteAccess> =>
  probeRouteAccess(await resolveChannelRoute(channel), headers, AUTH_PROBE_SECRET);

export const canSubscribe = async (headers: WSHeaders, channel: string): Promise<boolean> =>
  (await probeChannelAccess(headers, channel)) === 'granted';

export const reprobeChannelAccess = async (
  headers: WSHeaders,
  channel: string,
): Promise<RouteAccess> =>
  probeRouteAccess(await resolveChannelRoute(channel), headers, SYSTEM_PROBE_SECRET);
