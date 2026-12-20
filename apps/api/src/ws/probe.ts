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
import { normalizeEmail } from '#/modules/user/utils/normalizeEmail';
import { resolveOperationRoute } from '#/ws/operationRoute';
import { type RouteAccess, routeAccessOf } from '#/ws/routeAccess';

export type WSHeaders = Record<string, string>;
export type ProbeAccess = RouteAccess | 'spoofRejected';

export const SPOOF_USER_EMAIL_HEADER = 'x-spoof-user-email';
const SPOOFED_USER_EMAIL_HEADER = 'x-spoofed-user-email';
const SPOOFED_USER_ID_HEADER = 'x-spoofed-user-id';

// Only credential headers may cross into internal requests; a client must never smuggle x-auth-probe.
const ALLOWED_HEADERS = new Set(['authorization', SPOOF_USER_EMAIL_HEADER]);

export const sanitizeWSHeaders = (headers: unknown): WSHeaders => {
  if (typeof headers !== 'object' || headers === null) return {};
  const out: WSHeaders = {};
  for (const [key, value] of Object.entries(headers)) {
    const name = key.toLowerCase();
    if (ALLOWED_HEADERS.has(name) && typeof value === 'string') out[name] = value;
  }
  return out;
};

// spoofMiddleware falls back to the unspoofed actor if the spoofed email stops resolving or
// superadmin authority is lost; checking its response headers ensures a spoofed socket never runs
// as the unspoofed actor or silently switches to a different user with the same email.
export const isSpoofResponseHonored = (
  headers: WSHeaders,
  res: Response,
  expectedUserId?: string | null,
): boolean => {
  const spoofEmail = headers[SPOOF_USER_EMAIL_HEADER];
  if (!spoofEmail) return true;
  const honoredEmail = res.headers.get(SPOOFED_USER_EMAIL_HEADER);
  if (!honoredEmail || normalizeEmail(honoredEmail) !== normalizeEmail(spoofEmail)) return false;
  if (expectedUserId && res.headers.get(SPOOFED_USER_ID_HEADER) !== expectedUserId) return false;
  return true;
};

export type IdentityResolution =
  | { status: 'resolved'; model: 'User' | 'Token'; userId: string | null; email: string | null }
  | { status: 'anonymous' }
  | { status: 'spoofRejected' }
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
  if (access === 'rejected')
    return headers[SPOOF_USER_EMAIL_HEADER] ? { status: 'spoofRejected' } : { status: 'anonymous' };
  if (!isSpoofResponseHonored(headers, res)) return { status: 'spoofRejected' };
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
  expectedUserId?: string | null,
): Promise<ProbeAccess> => {
  if (!route) return 'rejected';
  const res = await app.request(route.path, {
    method: route.method,
    headers: { ...headers, [AUTH_PROBE_HEADER]: secret },
  });
  const access = routeAccessOf(res.status);
  if (access === 'granted' && !isSpoofResponseHonored(headers, res, expectedUserId))
    return 'spoofRejected';
  return access;
};

const resolveChannelRoute = async (channel: string): Promise<ResolvedOperation | null> => {
  const route = await resolveOperationRoute(channel);
  return route && Object.hasOwn(WS_CHANNELS, route.operationId) ? route : null;
};

export const probeChannelAccess = async (
  headers: WSHeaders,
  channel: string,
  expectedUserId?: string | null,
): Promise<ProbeAccess> =>
  probeRouteAccess(await resolveChannelRoute(channel), headers, AUTH_PROBE_SECRET, expectedUserId);

export const canSubscribe = async (headers: WSHeaders, channel: string): Promise<boolean> =>
  (await probeChannelAccess(headers, channel)) === 'granted';

export const reprobeChannelAccess = async (
  headers: WSHeaders,
  channel: string,
  expectedUserId?: string | null,
): Promise<ProbeAccess> =>
  probeRouteAccess(
    await resolveChannelRoute(channel),
    headers,
    SYSTEM_PROBE_SECRET,
    expectedUserId,
  );
