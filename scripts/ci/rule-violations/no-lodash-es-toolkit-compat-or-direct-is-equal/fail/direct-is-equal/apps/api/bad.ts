import { isEqual } from 'es-toolkit';

export const bad = (a: unknown, b: unknown) => isEqual(a, b);
