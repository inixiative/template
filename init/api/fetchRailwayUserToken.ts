import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ignoreNotFound } from '@inixiative/infra';
import { fetchProjectConfig } from '../utils/fetchProjectConfig';
import { fetchSecretOrThrow } from './fetchSecretOrThrow';
import { setSecretAsync } from './setSecretAsync';

const railwayCliConfigPath = join(homedir(), '.railway', 'config.json');

const fetchRailwayCliLoginToken = async (): Promise<string | undefined> => {
  const config = JSON.parse(await readFile(railwayCliConfigPath, 'utf-8').catch(() => '{}'));
  return config?.user?.accessToken ?? config?.user?.token ?? undefined;
};

export const fetchRailwayUserToken = async (): Promise<string> => {
  const projectId = (await fetchProjectConfig()).infisical.projectId;
  if (!projectId) throw new Error('Infisical project not configured. Run Infisical setup first.');

  const root = { projectId, environment: 'root' };
  const stored = await fetchSecretOrThrow('RAILWAY_USER_TOKEN', root).catch(ignoreNotFound);
  if (stored) return stored;

  const token = await fetchRailwayCliLoginToken();
  if (!token) throw new Error('Railway user token not found. Please run: railway login');
  await setSecretAsync(projectId, 'root', 'RAILWAY_USER_TOKEN', token);
  return token;
};
