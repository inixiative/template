import type { HydratedRecord } from '@template/db';

export const badCast = (record: Record<string, unknown>) => record as HydratedRecord;
