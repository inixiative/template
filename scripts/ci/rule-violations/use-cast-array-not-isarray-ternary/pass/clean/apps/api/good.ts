import { castArray } from '@template/shared/utils/castArray';

export const toArray = (value: unknown): unknown[] => castArray(value);
