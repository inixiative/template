import { join } from 'node:path';
import { pickBy } from 'lodash-es';
import { startThrowawayRedis } from '#tests/utils/startThrowawayRedis';
import {
  WS_INSTANCE_REPLY,
  type WSInstanceCommand,
  type WSInstanceReply,
} from '#tests/wsInstance/protocol';

const API_ROOT = join(import.meta.dir, '..', '..');

export type WSInstance = {
  send: (command: WSInstanceCommand) => Promise<unknown>;
  frames: (connectionId: string) => Promise<Record<string, unknown>[]>;
};

export type WSCluster = {
  instance: (name: string, options?: { subscribes?: boolean }) => Promise<WSInstance>;
  stop: () => Promise<void>;
};

const forwardRepliesFromStdout = async (
  stdout: ReadableStream<Uint8Array>,
  onReply: (reply: WSInstanceReply) => void,
): Promise<void> => {
  const decoder = new TextDecoder();
  let buffered = '';
  for await (const chunk of stdout) {
    buffered += decoder.decode(chunk, { stream: true });
    const lines = buffered.split('\n');
    buffered = lines.pop() ?? '';
    for (const line of lines) {
      if (line.startsWith(WS_INSTANCE_REPLY))
        onReply(JSON.parse(line.slice(WS_INSTANCE_REPLY.length)));
    }
  }
};

const spawnInstance = async (
  name: string,
  redisUrl: string,
  subscribes: boolean,
  track: (kill: () => void) => void,
): Promise<WSInstance> => {
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, 'instance.ts')], {
    cwd: API_ROOT,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      ...pickBy({ ...process.env }, (_, name) => name.startsWith('STORAGE_')),
      DATABASE_URL: process.env.DATABASE_URL,
      ENVIRONMENT: 'local',
      NODE_ENV: 'development',
      LOG_LEVEL: 'error',
      REDIS_URL: redisUrl,
      WS_INSTANCE_SUBSCRIBES: String(subscribes),
    },
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  track(() => proc.kill());

  const pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (err: Error) => void }
  >();
  let nextId = 0;
  let exitError: Error | undefined;
  const ready = Promise.withResolvers<void>();

  void forwardRepliesFromStdout(proc.stdout, (reply) => {
    if ('ready' in reply) return ready.resolve();
    const waiter = pending.get(reply.id);
    pending.delete(reply.id);
    if ('error' in reply) waiter?.reject(new Error(`${name}: ${reply.error}`));
    else waiter?.resolve(reply.result);
  });
  const stderr = new Response(proc.stderr).text();
  void proc.exited.then(async (code) => {
    exitError = new Error(`${name} exited (${code}):\n${await stderr}`);
    ready.reject(exitError);
    for (const waiter of pending.values()) waiter.reject(exitError);
    pending.clear();
  });

  await ready.promise;

  const send = (command: WSInstanceCommand): Promise<unknown> => {
    if (exitError) return Promise.reject(exitError);
    const id = nextId++;
    const result = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    proc.stdin.write(`${JSON.stringify({ id, command })}\n`);
    proc.stdin.flush();
    return result;
  };

  return {
    send,
    frames: (connectionId) =>
      send({ op: 'frames', connectionId }) as Promise<Record<string, unknown>[]>,
  };
};

export const startWsCluster = async (): Promise<WSCluster> => {
  const redis = await startThrowawayRedis();
  const kills: (() => void)[] = [];

  return {
    instance: (name, { subscribes = true } = {}) =>
      spawnInstance(name, redis.url, subscribes, (kill) => kills.push(kill)),
    stop: async () => {
      for (const kill of kills) kill();
      await redis.stop();
    },
  };
};
