import { get } from 'es-toolkit/compat';

export const bad = (row: Record<string, unknown>) => get(row, 'a.b');
