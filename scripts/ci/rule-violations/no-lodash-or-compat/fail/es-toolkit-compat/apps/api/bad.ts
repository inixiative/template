import { get } from 'es-toolkit/compat';

export const bad = (obj: Record<string, unknown>) => get(obj, 'a.b');
