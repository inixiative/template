import type { HydratedRecord } from '@template/db';

export const hydrate = <T extends Record<string, unknown>>(record: T): Promise<T & HydratedRecord> =>
  Promise.resolve(record as T & HydratedRecord);
