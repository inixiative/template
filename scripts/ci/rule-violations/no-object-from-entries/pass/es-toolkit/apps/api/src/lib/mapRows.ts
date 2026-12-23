import { keyBy, mapValues } from 'es-toolkit';

// Comments mentioning Object.fromEntries(...) do not count.
export const indexNames = (rows: { id: string; name: string }[]): Record<string, string> =>
  mapValues(keyBy(rows, 'id'), (row) => row.name);
