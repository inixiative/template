import type { HydratedRecord } from '@template/db';

export const badDoubleCast = (record: { id: string }) => record as unknown as HydratedRecord;
