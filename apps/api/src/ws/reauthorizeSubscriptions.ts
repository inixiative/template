/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses feature:auth
 */

import { parseChannelKey, refetchQueryEvent } from '@template/shared/ws';
import { normalizeEmail } from '#/modules/user/utils/normalizeEmail';
import { sendTo } from '#/ws/delivery';
import { wireChannelOf } from '#/ws/meChannel';
import {
  type IdentityResolution,
  reprobeChannelAccess,
  resolveIdentity,
  type WSHeaders,
} from '#/ws/probe';
import { connectionsById } from '#/ws/registry';
import { rejectChannel } from '#/ws/rejectChannel';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { resyncDataStream } from '#/ws/resyncDataStream';
import type { RouteAccess } from '#/ws/routeAccess';
import { reprobeStreamAccess } from '#/ws/streamProbe';
import type { WSSocket } from '#/ws/types';

const credentialKey = (headers: WSHeaders): string =>
  JSON.stringify(Object.entries(headers).sort(([a], [b]) => a.localeCompare(b)));

export const reauthorizeSubscriptions = async (
  ws: WSSocket,
  accessChangeCount: number,
  probes: Map<string, Promise<RouteAccess>>,
  identities: Map<string, Promise<IdentityResolution>>,
): Promise<void> => {
  const { headers, streams, channels } = ws.data;
  const isCurrent = () =>
    connectionsById.has(ws.data.connectionId) && accessChangeCount === ws.data.accessChangeCount;
  const credKey = credentialKey(headers);

  // spoofMiddleware falls back to the unspoofed actor if the spoofed email stops resolving or
  // superadmin role is revoked, so a bare route probe cannot confirm continuity of a spoofed socket.
  const spoofEmail = headers['x-spoof-user-email'];
  if (spoofEmail) {
    let identityPromise = identities.get(credKey);
    if (!identityPromise) {
      identityPromise = resolveIdentity(headers).catch(
        (): IdentityResolution => ({ status: 'retryable' }),
      );
      identities.set(credKey, identityPromise);
    }
    const identity = await identityPromise;
    if (!isCurrent()) return;
    const spoofValid =
      identity.status === 'resolved' &&
      identity.userId === ws.data.userId &&
      Boolean(identity.email) &&
      normalizeEmail(identity.email as string) === normalizeEmail(spoofEmail);
    if (!spoofValid) {
      const reason = identity.status === 'retryable' ? 'retryable' : 'rejected';
      for (const stream of [...streams]) rejectDataStream(ws, stream, reason);
      for (const channel of [...channels]) rejectChannel(ws, channel, reason);
      ws.data.paused = undefined;
      return;
    }
  }

  const probe = (kind: 'stream' | 'channel', name: string) => {
    const key = JSON.stringify([credKey, kind, name]);
    let result = probes.get(key);
    if (!result) {
      const check = kind === 'stream' ? reprobeStreamAccess : reprobeChannelAccess;
      result = check(headers, name).catch((): RouteAccess => 'retryable');
      probes.set(key, result);
    }
    return result;
  };

  for (const stream of [...streams]) {
    if (!isCurrent()) return;
    const access = await probe('stream', stream);
    if (!isCurrent()) return;
    if (!streams.has(stream)) continue;
    if (access === 'rejected' || access === 'retryable') rejectDataStream(ws, stream, access);
  }
  for (const channel of [...channels]) {
    if (!isCurrent()) return;
    const access = await probe('channel', wireChannelOf(channel));
    if (!isCurrent()) return;
    if (!channels.has(channel)) continue;
    if (access === 'rejected' || access === 'retryable') rejectChannel(ws, channel, access);
  }
  if (!isCurrent()) return;

  const missed = ws.data.paused;
  ws.data.paused = undefined;
  if (!missed) return;
  for (const stream of missed.missedStreams) {
    if (streams.has(stream)) resyncDataStream(ws, stream);
  }
  for (const channel of missed.missedChannels) {
    if (channels.has(channel))
      sendTo(ws, refetchQueryEvent(parseChannelKey(wireChannelOf(channel))));
  }
};
