import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REDIS_IMAGE = 'redis:7-alpine';
const REDIS_READY_TIMEOUT_MS = 15_000;
const OWNER_LABEL = 'template.throwaway-redis.owner-pid';

const resolveDocker = (): string => {
  const candidates = [
    Bun.which('docker'),
    join(homedir(), '.docker/bin/docker'),
    '/Applications/Docker.app/Contents/Resources/bin/docker',
  ];
  const docker = candidates.find((candidate) => candidate && existsSync(candidate));
  if (!docker) throw new Error('These tests need docker for a real Redis.');
  return docker;
};

const runDocker = async (docker: string, args: string[]): Promise<string> => {
  const proc = Bun.spawn([docker, ...args], { stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`docker ${args.join(' ')} failed: ${err.trim()}`);
  return out.trim();
};

const waitForRedis = async (docker: string, container: string): Promise<void> => {
  const deadline = Date.now() + REDIS_READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const ping = await runDocker(docker, ['exec', container, 'redis-cli', 'ping']).catch(() => '');
    if (ping === 'PONG') return;
    await Bun.sleep(100);
  }
  throw new Error('The throwaway Redis did not come up.');
};

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const removeOrphanedContainers = async (docker: string): Promise<void> => {
  const listed = await runDocker(docker, [
    'ps',
    '-a',
    '--filter',
    `label=${OWNER_LABEL}`,
    '--format',
    `{{.ID}} {{.Label "${OWNER_LABEL}"}}`,
  ]);
  const orphans = listed
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(' '))
    .filter(([, owner]) => !isAlive(Number(owner)))
    .map(([id]) => id as string);
  if (orphans.length > 0) await runDocker(docker, ['rm', '-f', ...orphans]);
};

export const startThrowawayRedis = async (): Promise<{
  url: string;
  stop: () => Promise<void>;
}> => {
  const docker = resolveDocker();
  await removeOrphanedContainers(docker);
  const container = await runDocker(docker, [
    'run',
    '-d',
    '--rm',
    '--label',
    `${OWNER_LABEL}=${process.pid}`,
    '-p',
    '127.0.0.1::6379',
    REDIS_IMAGE,
  ]);

  const stop = async () => {
    await runDocker(docker, ['rm', '-f', container]).catch(() => undefined);
  };

  try {
    await waitForRedis(docker, container);
    const hostPort = (await runDocker(docker, ['port', container, '6379']))
      .split('\n')[0]
      ?.split(':')
      .pop();
    return { url: `redis://127.0.0.1:${hostPort}`, stop };
  } catch (err) {
    await stop();
    throw err;
  }
};
