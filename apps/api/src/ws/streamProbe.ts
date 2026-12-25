/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { SYSTEM_PROBE_SECRET } from '#/lib/utils/authProbe';
import { probeRouteAccess, type SocketAccess, type WSHeaders } from '#/ws/probe';
import { resolveStreamRoute } from '#/ws/streamRoute';

export const reprobeStreamAccess = async (
  headers: WSHeaders,
  stream: string,
  expectedUserId: string | null,
): Promise<SocketAccess> => {
  const resolved = await resolveStreamRoute(stream);
  return probeRouteAccess(resolved?.route ?? null, headers, SYSTEM_PROBE_SECRET, expectedUserId);
};
