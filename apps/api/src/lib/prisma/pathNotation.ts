/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
export { isValidPathNotation } from '@template/shared/utils/isValidPathNotation';

export const buildNestedPath = (path: string, value: unknown): Record<string, unknown> => {
  const parts = path.split('.');

  if (parts.length === 1) {
    return { [path]: value };
  }

  const [first, ...rest] = parts;
  return { [first]: buildNestedPath(rest.join('.'), value) };
};
