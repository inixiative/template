import { some } from 'lodash-es';

export const bad = (obj: Record<string, unknown>) => some(obj, Boolean);
