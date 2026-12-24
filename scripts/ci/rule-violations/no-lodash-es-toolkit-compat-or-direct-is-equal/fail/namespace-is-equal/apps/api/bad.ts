import * as toolkit from 'es-toolkit';

export const bad = (a: unknown, b: unknown) => toolkit.isEqual(a, b);
