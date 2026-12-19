/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses infrastructure:redis
 */
import { redisPublisher, redisSubscriber } from '@template/db';
import { LogScope, log } from '@template/shared/logger';
import { type StreamAppend, streamAppendFrame } from '@template/shared/ws';
import { broadcastLocal, sendToChannelLocal, sendToStreamLocal } from '#/ws/delivery';
import { pauseAndReauthorizeSubscriptions } from '#/ws/pauseAndReauthorizeSubscriptions';
import { publishStreamAppend } from '#/ws/queries/publishStreamAppend';
import { connectionIdsByStream, connectionsById } from '#/ws/registry';
import { resyncDataStream } from '#/ws/resyncDataStream';
import { inStreamOrder } from '#/ws/streamPublishOrder';
import { streamSeqKey } from '#/ws/streamSeq';
import type { WSOutbound } from '#/ws/types';

const WS_CHANNEL = 'ws:broadcast';

type PubSubMessage =
  | { type: 'socketAccessChange'; affectedUserIds: string[] | null; origin: string }
  | { type: 'channel'; target: string; event: WSOutbound }
  | { type: 'broadcast'; event: WSOutbound }
  | { type: 'stream'; target: string; userIds?: string[]; seqs: number[]; append: StreamAppend }
  | { type: 'streamResync'; target: string; origin: string };

const RESYNC_RETRY_MS = 1_000;

let initialized = false;
let pubsubEnabled = false;

// An unsequenced append would drift its holders, so they re-open for a snapshot instead.
const resyncLocalHolders = (stream: string): void => {
  for (const id of [...(connectionIdsByStream.get(stream) ?? [])]) {
    const ws = connectionsById.get(id);
    if (!ws) continue;
    void ws.data.queue.run(async () => {
      if (connectionsById.has(id) && ws.data.streams.has(stream)) resyncDataStream(ws, stream);
    });
  }
};

// Appends published while the subscriber was down never reached this instance, and a quiet stream
// would never show the gap. The subscribe reply proves the channel is live before the resync.
const resyncAfterSubscriberReconnect = (sub: ReturnType<typeof redisSubscriber>): void => {
  let dropped = false;
  sub.on('close', () => {
    dropped = true;
  });
  sub.on('ready', () => {
    if (!dropped) return;
    dropped = false;
    sub.subscribe(WS_CHANNEL).then(
      () => pauseAndReauthorizeSubscriptions(null, true),
      (err: unknown) => {
        dropped = true;
        log.error('Failed to resubscribe after a Redis reconnect:', err);
      },
    );
  });
};

const deliverStreamAppend = ({
  target,
  userIds,
  seqs,
  append,
}: Extract<PubSubMessage, { type: 'stream' }>): void => {
  const frame = (seq: number | undefined) =>
    seq === undefined ? null : JSON.stringify(streamAppendFrame(target, seq, append));
  if (!userIds) {
    const shared = frame(seqs[0]);
    sendToStreamLocal(target, () => shared);
    return;
  }
  const seqByUserId = new Map(userIds.map((userId, index) => [userId, seqs[index]]));
  sendToStreamLocal(target, (ws) =>
    frame(ws.data.userId ? seqByUserId.get(ws.data.userId) : undefined),
  );
};

const deliverLocal = (message: PubSubMessage): void => {
  switch (message.type) {
    case 'socketAccessChange':
      if (message.origin !== INSTANCE_ID) pauseAndReauthorizeSubscriptions(message.affectedUserIds);
      break;
    case 'channel':
      sendToChannelLocal(message.target, message.event);
      break;
    case 'stream':
      deliverStreamAppend(message);
      break;
    case 'streamResync':
      if (message.origin !== INSTANCE_ID) resyncLocalHolders(message.target);
      break;
    case 'broadcast':
      broadcastLocal(message.event);
      break;
  }
};

// Only socket-holding processes subscribe; publishers (the job worker too) always publish through Redis.
export const initWebSocketPubSub = async (): Promise<void> => {
  if (initialized) return;

  try {
    const sub = redisSubscriber();
    await sub.subscribe(WS_CHANNEL);

    sub.on('message', (channel, message) => {
      if (channel !== WS_CHANNEL) return;

      try {
        deliverLocal(JSON.parse(message) as PubSubMessage);
      } catch (err) {
        log.error('Failed to process pub/sub message:', err);
      }
    });
    resyncAfterSubscriberReconnect(sub);

    pubsubEnabled = true;
    // Only a successful subscription marks init done — a failure leaves it retryable.
    initialized = true;
    log.info('Pub/Sub Enabled', LogScope.ws);
  } catch (err) {
    log.warn('⚠️ WebSocket pub/sub disabled (Redis unavailable):', err);
    pubsubEnabled = false;
  }
};

const publish = async (
  message: Extract<PubSubMessage, { type: 'broadcast' | 'channel' }>,
): Promise<void> => {
  try {
    await redisPublisher().publish(WS_CHANNEL, JSON.stringify(message));
  } catch (err) {
    log.error('Failed to publish to Redis:', err);
    deliverLocal(message);
  }
};

export const sendToChannel = (channel: string, event: WSOutbound): Promise<void> =>
  publish({ type: 'channel', target: channel, event });

const INSTANCE_ID = Bun.randomUUIDv7();
export const publishSocketAccessChange = async (
  affectedUserIds: (string | null)[],
): Promise<void> => {
  const uniqueUserIds = affectedUserIds.includes(null)
    ? null
    : [...new Set(affectedUserIds.filter((id) => id !== null))];
  pauseAndReauthorizeSubscriptions(uniqueUserIds);
  try {
    await redisPublisher().publish(
      WS_CHANNEL,
      JSON.stringify({
        type: 'socketAccessChange',
        affectedUserIds: uniqueUserIds,
        origin: INSTANCE_ID,
      }),
    );
  } catch (err) {
    log.error('Failed to publish socket access change, retrying:', err);
    pendingRepublishes.add(null);
    retryPendingRepublishes();
  }
};

const pendingRepublishes = new Set<string | null>();
let isRepublishing = false;

const retryPendingRepublishes = (): void => {
  setTimeout(() => void publishPendingRepublishes(), RESYNC_RETRY_MS).unref?.();
};

// Holders on other instances missed the append too, so every instance hears a resync once Redis is back.
const publishPendingRepublishes = async (): Promise<void> => {
  if (isRepublishing) return;
  isRepublishing = true;
  try {
    while (pendingRepublishes.size > 0) {
      const [republishTarget] = pendingRepublishes;
      pendingRepublishes.delete(republishTarget);
      const message =
        republishTarget === null
          ? { type: 'socketAccessChange', affectedUserIds: null, origin: INSTANCE_ID }
          : { type: 'streamResync', target: republishTarget, origin: INSTANCE_ID };
      try {
        await redisPublisher().publish(WS_CHANNEL, JSON.stringify(message));
      } catch (err) {
        pendingRepublishes.add(republishTarget);
        throw err;
      }
    }
  } catch {
    retryPendingRepublishes();
  } finally {
    isRepublishing = false;
  }
};

const resyncEverywhere = (stream: string): void => {
  resyncLocalHolders(stream);
  pendingRepublishes.add(stream);
  void publishPendingRepublishes();
};

// Serialized per stream so this instance publishes a stream's appends in emission order.
export const appendToStream = (
  stream: string,
  append: StreamAppend,
  userIds?: string[],
): Promise<void> =>
  inStreamOrder(stream, async () => {
    const recipients = userIds && [...new Set(userIds)];
    const seqKeys = recipients
      ? recipients.map((userId) => streamSeqKey(stream, userId))
      : [streamSeqKey(stream)];
    try {
      await publishStreamAppend(redisPublisher(), WS_CHANNEL, seqKeys, {
        type: 'stream',
        target: stream,
        ...(recipients ? { userIds: recipients } : {}),
        append,
      });
    } catch (err) {
      // maxRetriesPerRequest: null queues the eval through an outage; only a Redis error lands here.
      log.error(`Failed to publish a stream append (${stream}); resyncing its holders:`, err);
      resyncEverywhere(stream);
    }
  });

export const broadcast = (event: WSOutbound): Promise<void> =>
  publish({ type: 'broadcast', event });

export const isPubSubEnabled = (): boolean => {
  return pubsubEnabled;
};
