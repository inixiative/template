import { castArray } from '@template/shared/utils/castArray';
import { isEqualValue } from '@template/shared/utils/isEqualValue';
import { mapValues, omit } from 'es-toolkit';

// Comments mentioning from 'lodash-es' must not trigger a false alarm.
export const ok = (obj: Record<string, number>) =>
  isEqualValue(mapValues(omit(obj, ['secret']), (n) => castArray(n)), {});
