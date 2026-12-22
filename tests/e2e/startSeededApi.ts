import { resolve } from 'node:path';
import { startThrowawayRedis } from '../../apps/api/tests/utils/startThrowawayRedis';

const API_DIR = resolve(import.meta.dir, '../../apps/api');
const STARTS_WITHIN_MS = 30_000;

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
  const redis = await startThrowawayRedis();
  // why: ENVIRONMENT=test swaps Redis for a mock that never answers BullMQ's Lua scripts
  const env = {
    ...process.env,
    ENVIRONMENT: 'local',
    REDIS_URL: redis.url,
    REDIS_BULLMQ_URL: redis.url,
  };
  const runInApi = (cmd: string[], extraEnv = {}) =>
    Bun.spawn(['bun', 'run', ...cmd], {
      cwd: API_DIR,
      env: { ...env, ...extraEnv },
      stdout: 'ignore',
      stderr: 'inherit',
    });
  const running: ReturnType<typeof runInApi>[] = [];
  const stop = async () => {
    for (const api of running) api.kill();
    await redis.stop();
  };

  try {
    if (await runInApi(['scripts/seed.ts', '--prime']).exited) throw new Error('seeding failed');

    const port = unusedPort();
    const api = runInApi(['src/index.ts'], { PORT: port });
    running.push(api);
    const deadline = Date.now() + STARTS_WITHIN_MS;
    while (!(await answersHealthCheck(port))) {
      if (api.exitCode !== null) throw new Error(`the API exited with ${api.exitCode}`);
      if (Date.now() > deadline) throw new Error('the API did not answer /health');
      await Bun.sleep(100);
    }
    return { port, stop };
  } catch (error) {
    await stop();
    throw error;
  }
};
