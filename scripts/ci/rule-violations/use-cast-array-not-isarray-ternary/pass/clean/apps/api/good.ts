import { castArray } from '@template/shared/utils';

export const toArray = (value: unknown): unknown[] => castArray(value);
