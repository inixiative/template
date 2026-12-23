import get from 'es-toolkit/compat/get';

export const bad = (obj: Record<string, unknown>) => get(obj, 'a.b');
