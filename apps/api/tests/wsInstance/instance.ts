import { db, redisPublisher, redisSubscriber } from '@template/db';
import { registerHooks } from '#/hooks';
import { websocketHandler } from '#/ws/handler';
import { pauseAndReauthorizeSubscriptions } from '#/ws/pauseAndReauthorizeSubscriptions';
import {
  appendToStream,
  initWebSocketPubSub,
  registerSocketAccessChangeHandler,
} from '#/ws/pubsub';
import { addConnection } from '#/ws/registry';
import { subscribeToStream } from '#/ws/streamSubscriptions';
import { createTestSocket, sentFrames, type TestSocketHandle } from '#tests/createTestSocket';
import {
  WS_INSTANCE_REPLY,
  type WSInstanceCommand,
  type WSInstanceReply,
} from '#tests/wsInstance/protocol';

registerHooks();

const sockets = new Map<string, TestSocketHandle>();

const open = async ({
  connectionId,
  stream,
  userId,
  authorization,
}: Extract<WSInstanceCommand, { op: 'open' }>) => {
  let handle = sockets.get(connectionId);
  if (!handle) {
    handle = createTestSocket({
      connectionId,
      userId,
      headers: authorization ? { authorization } : {},
    });
    sockets.set(connectionId, handle);
    websocketHandler.open(handle.socket);
  }
  await websocketHandler.message(handle.socket, JSON.stringify({ action: 'open', stream }));
};

const hold = ({
  connectionId,
  stream,
  userId,
  authorization,
}: Extract<WSInstanceCommand, { op: 'hold' }>) => {
  const handle =
    sockets.get(connectionId) ??
    createTestSocket({ connectionId, userId, headers: authorization ? { authorization } : {} });
  sockets.set(connectionId, handle);
  addConnection(handle.socket);
  subscribeToStream(handle.socket, stream);
};

const append = ({ stream, ids, userIds }: Extract<WSInstanceCommand, { op: 'append' }>) =>
  Promise.all(
    ids.map((id) => appendToStream(stream, { type: 'upsert', payload: { id } }, userIds)),
  );

let subscriberBack: Promise<void> = Promise.resolve();

const dropSubscriber = async (downMs: number) => {
  const sub = redisSubscriber();
  const retryStrategy = sub.options.retryStrategy;
  sub.options.retryStrategy = () => downMs;
  const closed = new Promise((resolve) => sub.once('close', resolve));
  subscriberBack = new Promise<void>((resolve) => sub.once('ready', resolve)).then(() => {
    sub.options.retryStrategy = retryStrategy;
  });
  sub.disconnect(true);
  await closed;
};

const failAppends = (count: number) => {
  const redis = redisPublisher();
  const evaluate = redis.eval.bind(redis);
  let remaining = count;
  redis.eval = ((...args: Parameters<typeof evaluate>) =>
    remaining-- > 0
      ? Promise.reject(new Error('eval refused'))
      : evaluate(...args)) as typeof redis.eval;
};

const run = async (command: WSInstanceCommand): Promise<unknown> => {
  switch (command.op) {
    case 'open':
      return open(command);
    case 'revokeToken':
      await db.token.update({ where: { id: command.tokenId }, data: { isActive: false } });
      return;
    case 'hold':
      return hold(command);
    case 'append':
      return append(command);
    case 'frames':
      return sentFrames(sockets.get(command.connectionId)?.sent ?? []);
    case 'clearFrames': {
      const handle = sockets.get(command.connectionId);
      if (handle) handle.sent.length = 0;
      return;
    }
    case 'dropSubscriber':
      return dropSubscriber(command.downMs);
    case 'awaitSubscriber':
      return subscriberBack;
    case 'failAppends':
      return failAppends(command.count);
  }
};

const reply = (message: WSInstanceReply) =>
  process.stdout.write(`${WS_INSTANCE_REPLY}${JSON.stringify(message)}\n`);

if (process.env.WS_INSTANCE_SUBSCRIBES === 'true') {
  registerSocketAccessChangeHandler(pauseAndReauthorizeSubscriptions);
  await initWebSocketPubSub();
}
await redisPublisher().ping();
reply({ ready: true });

for await (const line of console) {
  const { id, command } = JSON.parse(line) as { id: number; command: WSInstanceCommand };
  try {
    reply({ id, result: (await run(command)) ?? null });
  } catch (err) {
    reply({ id, error: String(err) });
  }
}
