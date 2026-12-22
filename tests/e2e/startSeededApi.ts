import { resolve } from 'node:path';
import { isLocalDatabaseUrl } from '../../scripts/db/requireLocalDatabase';

const API_DIR = resolve(import.meta.dir, '../../apps/api');
const REDIS_DATABASE = 15;
const STARTS_WITHIN_MS = 30_000;

const emptyRedisDatabase = async () => {
  const url = new URL(process.env.REDIS_BULLMQ_URL ?? '');
  if (!isLocalDatabaseUrl(url.toString())) throw new Error(`Refused: ${url.host} is not local.`);
  url.pathname = `/${REDIS_DATABASE}`;
  const redis = new Bun.RedisClient(url.toString());
  await redis.send('FLUSHDB', []);
  redis.close();
  return url.toString();
};

const unusedPort = () => {
  const probe = Bun.serve({ port: 0, fetch: () => new Response() });
  const { port } = probe;
  probe.stop(true);
  return String(port);
};

const answersHealthCheck = (port: string) =>
  fetch(`http://localhost:${port}/health`).then(
    (response) => response.ok,
    () => false,
  );

export const startSeededApi = async () => {
  const redisUrl = await emptyRedisDatabase();
  const port = unusedPort();
  // why: ENVIRONMENT=test swaps Redis for a mock that never answers BullMQ's Lua scripts
  const env = {
    ...process.env,
    ENVIRONMENT: 'local',
    PORT: port,
    REDIS_URL: redisUrl,
    REDIS_BULLMQ_URL: redisUrl,
  };
  const runInApi = (...cmd: string[]) =>
    Bun.spawn(['bun', 'run', ...cmd], { cwd: API_DIR, env, stdout: 'ignore', stderr: 'inherit' });

  if (await runInApi('scripts/seed.ts', '--prime').exited) throw new Error('seeding failed');

  const api = runInApi('src/index.ts');
  const deadline = Date.now() + STARTS_WITHIN_MS;
  while (!(await answersHealthCheck(port))) {
    if (api.exitCode !== null) throw new Error(`the API exited with ${api.exitCode}`);
    if (Date.now() > deadline) throw new Error('the API did not answer /health');
    await Bun.sleep(100);
  }
  return { port, stop: () => api.kill() };
};
