import { mapValues, omit } from 'es-toolkit';
import { castArray, someValue } from '@template/shared/utils';

export const ok = (obj: Record<string, number>) =>
  someValue(mapValues(omit(obj, ['secret']), (n) => castArray(n)), (v) => v.length > 0);
