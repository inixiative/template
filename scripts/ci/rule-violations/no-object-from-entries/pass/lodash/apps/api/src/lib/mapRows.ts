import { keyBy, mapValues } from 'lodash-es';

// Comments mentioning Object.fromEntries(...) do not count.
export const indexNames = (rows: { id: string; name: string }[]): Record<string, string> =>
  mapValues(keyBy(rows, 'id'), (row) => row.name);
