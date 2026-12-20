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
const ACCESS_CHANGE_PUBLISH_TIMEOUT_MS = 1_000;

type SocketAccessChangeHandler = (userIds: string[] | null, hasMissedEvents?: boolean) => void;

let initialized = false;
let pubsubEnabled = false;
let socketAccessChangeHandler: SocketAccessChangeHandler | null = null;

export const registerSocketAccessChangeHandler = (handler: SocketAccessChangeHandler): void => {
  socketAccessChangeHandler = handler;
};

const notifyLocalAccessChange = (userIds: string[] | null, hasMissedEvents = false): void => {
  socketAccessChangeHandler?.(userIds, hasMissedEvents);
};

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
      () => notifyLocalAccessChange(null, true),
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
      if (message.origin !== INSTANCE_ID) notifyLocalAccessChange(message.affectedUserIds);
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

const publishAccessChangeFrame = (frame: string): Promise<number> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    redisPublisher()
      .publish(WS_CHANNEL, frame)
      .finally(() => clearTimeout(timer)),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Timed out publishing socket access change to Redis')),
        ACCESS_CHANGE_PUBLISH_TIMEOUT_MS,
      );
      timer.unref?.();
    }),
  ]);
};

export const publishSocketAccessChange = async (
  affectedUserIds: (string | null)[],
): Promise<void> => {
  const uniqueUserIds = affectedUserIds.includes(null)
    ? null
    : [...new Set(affectedUserIds.filter((id) => id !== null))];
  notifyLocalAccessChange(uniqueUserIds);
  try {
    await publishAccessChangeFrame(
      JSON.stringify({
        type: 'socketAccessChange',
        affectedUserIds: uniqueUserIds,
        origin: INSTANCE_ID,
      }),
    );
  } catch (err) {
    log.error('Failed to publish socket access change, retrying:', err);
    pendingAccessChangeRepublish = true;
    retryPendingRepublishes();
  }
};

let pendingAccessChangeRepublish = false;
const pendingStreamResyncs = new Set<string>();
let isRepublishing = false;

const retryPendingRepublishes = (): void => {
  setTimeout(() => void publishPendingRepublishes(), RESYNC_RETRY_MS).unref?.();
};

// Holders on other instances missed the append or access change too, so every instance recovers once Redis is back.
const publishPendingRepublishes = async (): Promise<void> => {
  if (isRepublishing) return;
  isRepublishing = true;
  try {
    while (pendingAccessChangeRepublish || pendingStreamResyncs.size > 0) {
      if (pendingAccessChangeRepublish) {
        pendingAccessChangeRepublish = false;
        try {
          await publishAccessChangeFrame(
            JSON.stringify({
              type: 'socketAccessChange',
              affectedUserIds: null,
              origin: INSTANCE_ID,
            }),
          );
        } catch (err) {
          pendingAccessChangeRepublish = true;
          throw err;
        }
        continue;
      }
      const [stream] = pendingStreamResyncs;
      pendingStreamResyncs.delete(stream);
      try {
        await redisPublisher().publish(
          WS_CHANNEL,
          JSON.stringify({ type: 'streamResync', target: stream, origin: INSTANCE_ID }),
        );
      } catch (err) {
        pendingStreamResyncs.add(stream);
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
  pendingStreamResyncs.add(stream);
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
