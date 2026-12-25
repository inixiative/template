import { keyBy, omit, pick } from 'es-toolkit';

export const clean = (rows: Array<{ id: string; secret?: string }>) =>
  keyBy(
    rows.map((row) => pick(omit(row, ['secret']), ['id'])),
    (row) => row.id,
  );
