/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
// why: a field-to-field comparison must stay read-only; one keystroke in a literal editor would silently rewrite it
const collectComparedPaths = (node: unknown, key: string, found: Set<string>): Set<string> => {
  if (Array.isArray(node)) {
    for (const child of node) collectComparedPaths(child, key, found);
    return found;
  }
  if (!node || typeof node !== 'object') return found;
  const record = node as Record<string, unknown>;
  const isComparison = typeof record.path === 'string' && typeof record.field === 'string';
  if (isComparison && `${record.field}\u0000${String(record.operator)}` === key)
    found.add(record.path as string);
  for (const child of Object.values(record)) collectComparedPaths(child, key, found);
  return found;
};

export const comparedFieldPaths = (
  tree: unknown,
  field: string | undefined,
  operator: string | undefined,
): string[] => [...collectComparedPaths(tree, `${field}\u0000${operator}`, new Set())];
