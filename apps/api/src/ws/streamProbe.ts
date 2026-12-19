/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */
import { SYSTEM_PROBE_SECRET } from '#/lib/utils/authProbe';
import type { ProjectRows, ReadProjection } from '#/types/appEnv';
import { probeRouteAccess, type WSHeaders } from '#/ws/probe';
import type { RouteAccess } from '#/ws/routeAccess';
import { resolveStreamRoute } from '#/ws/streamRoute';

export type StreamAccess = RouteAccess | ProjectRows;

export const streamAccessOf = (access: RouteAccess, { project }: ReadProjection): StreamAccess => {
  if (access !== 'granted') return access;
  return project === null ? 'granted' : (project ?? 'rejected');
};

export const reprobeStreamAccess = async (
  headers: WSHeaders,
  stream: string,
): Promise<StreamAccess> => {
  const resolved = await resolveStreamRoute(stream);
  if (!resolved) return 'rejected';
  const readProjection: ReadProjection = {};
  const access = await probeRouteAccess(resolved.route, headers, SYSTEM_PROBE_SECRET, {
    readProjection,
  });
  return streamAccessOf(access, readProjection);
};
