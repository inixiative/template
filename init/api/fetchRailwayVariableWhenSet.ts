import { railwayOperations } from '@inixiative/infra/railway';
import { delay } from '../utils/delay';
import { railwayClient } from './railwayClient';

export const fetchRailwayVariableWhenSet = async ({
  projectId,
  environmentId,
  serviceId,
  names,
  attempts,
  delayMs,
}: {
  projectId: string;
  environmentId: string;
  serviceId: string;
  names: string[];
  attempts: number;
  delayMs: number;
}): Promise<string> => {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const variables = await railwayOperations['variables.read'](railwayClient, {
      projectId,
      environmentId,
      serviceId,
    });
    const value = names.map((name) => variables[name]).find(Boolean);
    if (value) return value;
    if (attempt < attempts) await delay(delayMs);
  }
  throw new Error(`${names.join(' or ')} not set on Railway service ${serviceId} yet`);
};
