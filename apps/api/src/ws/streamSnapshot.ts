/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { app } from '#/app';
import type { ProjectRows, ReadProjection } from '#/types/appEnv';
import type { WSHeaders } from '#/ws/probe';
import { type RouteAccess, routeAccessOf } from '#/ws/routeAccess';
import { streamAccessOf } from '#/ws/streamProbe';
import { resolveStreamRoute } from '#/ws/streamRoute';

export type StreamRead =
  | { access: 'granted'; payload: unknown; project?: ProjectRows }
  | { access: Exclude<RouteAccess, 'granted'> };

// Not a probe: the route runs, and its 2xx body is both the authorization and the snapshot.
export const fetchStreamSnapshot = async (
  headers: WSHeaders,
  stream: string,
): Promise<StreamRead> => {
  const resolved = await resolveStreamRoute(stream);
  if (!resolved) return { access: 'rejected' };
  const readProjection: ReadProjection = {};
  const res = await app.request(resolved.route.path, { headers }, { readProjection });
  const access = streamAccessOf(routeAccessOf(res.status), readProjection);
  if (access === 'rejected' || access === 'retryable') return { access };
  return {
    access: 'granted',
    payload: await res.json(),
    project: readProjection.project ?? undefined,
  };
};
