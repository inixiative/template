import { delay } from '../delay';
import { fetchRailwayRenderedVariablesWithCli } from './fetchRailwayRenderedVariablesWithCli';

export const fetchRailwayVariableWhenSet = async ({
  projectId,
  serviceId,
  environmentName,
  names,
  attempts,
  delayMs,
}: {
  projectId: string;
  serviceId: string;
  environmentName: string;
  names: string[];
  attempts: number;
  delayMs: number;
}): Promise<string> => {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const variables = await fetchRailwayRenderedVariablesWithCli({
      projectId,
      serviceId,
      environmentName,
    });
    const value = names.map((name) => variables[name]).find(Boolean);
    if (value) return value;
    if (attempt < attempts) await delay(delayMs);
  }
  throw new Error(`${names.join(' or ')} not set on Railway service ${serviceId} yet`);
};
