/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { app } from '#/app';
import { isSpoofHonoredByResponse, type ProbeAccess, type WSHeaders } from '#/ws/probe';
import { routeAccessOf } from '#/ws/routeAccess';
import { resolveStreamRoute } from '#/ws/streamRoute';

export type StreamRead =
  | { access: 'granted'; payload: unknown }
  | { access: Exclude<ProbeAccess, 'granted'> };

// Not a probe: the route runs, and its 2xx body is both the authorization and the snapshot.
export const fetchStreamSnapshot = async (
  headers: WSHeaders,
  stream: string,
  expectedUserId?: string | null,
): Promise<StreamRead> => {
  const resolved = await resolveStreamRoute(stream);
  if (!resolved) return { access: 'rejected' };
  const res = await app.request(resolved.route.path, { headers });
  const access = routeAccessOf(res.status);
  if (access !== 'granted') return { access };
  if (!isSpoofHonoredByResponse(headers, res, expectedUserId)) return { access: 'spoofRejected' };
  return { access, payload: await res.json() };
};
