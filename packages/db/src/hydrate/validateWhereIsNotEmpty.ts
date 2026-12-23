/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { isEmptyObject } from 'es-toolkit';

export const validateWhereIsNotEmpty = (where: Record<string, unknown>): void => {
  if (!where || isEmptyObject(where)) {
    throw new Error('fetchLens: refusing to run with an empty where — narrow the lens');
  }
};
