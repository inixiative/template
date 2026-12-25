import { isEqual } from 'es-toolkit/predicate';

export const bad = (a: unknown, b: unknown) => isEqual(a, b);
