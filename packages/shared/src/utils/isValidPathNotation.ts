/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
export const PATH_NOTATION_SEGMENT = '_?[a-zA-Z0-9]+';
export const DEFAULT_MAX_PATH_DEPTH = 5;
export const PATH_NOTATION_SOURCE = `${PATH_NOTATION_SEGMENT}(?:\\.${PATH_NOTATION_SEGMENT}){0,${DEFAULT_MAX_PATH_DEPTH - 1}}`;

const PATH_NOTATION_ANY_DEPTH = new RegExp(
  `^${PATH_NOTATION_SEGMENT}(?:\\.${PATH_NOTATION_SEGMENT})*$`,
);

// Allows camelCase and Prisma meta-fields (_count, _max, etc.); rejects snake_case.
export const isValidPathNotation = (path: string, maxDepth = DEFAULT_MAX_PATH_DEPTH): boolean => {
  if (!PATH_NOTATION_ANY_DEPTH.test(path)) return false;
  return path.split('.').length <= maxDepth;
};
