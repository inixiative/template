/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { app } from '#/app';
import { type SocketAccess, socketAccessOf, type WSHeaders } from '#/ws/probe';
import { resolveStreamRoute } from '#/ws/streamRoute';

export type StreamRead =
  | { access: 'granted'; payload: unknown }
  | { access: Exclude<SocketAccess, 'granted'> };

// Not a probe: the route runs, and its 2xx body is both the authorization and the snapshot.
export const fetchStreamSnapshot = async (
  headers: WSHeaders,
  stream: string,
  expectedUserId: string | null,
): Promise<StreamRead> => {
  const resolved = await resolveStreamRoute(stream);
  if (!resolved) return { access: 'rejected' };
  const res = await app.request(resolved.route.path, { headers });
  const access = socketAccessOf(headers, res, expectedUserId);
  if (access !== 'granted') return { access };
  return { access, payload: await res.json() };
};
