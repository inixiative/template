import { omit } from 'lodash-es';

export const bad = (row: Record<string, unknown>) => omit(row, 'secret');
