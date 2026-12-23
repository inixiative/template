import { isEqualWith, omit, pick } from 'es-toolkit';

export const clean = (row: Record<string, unknown>) =>
  isEqualWith(omit(row, ['secret']), pick(row, ['id']), () => undefined);
