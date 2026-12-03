/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { Decoration } from '@inixiative/rules-builder';

export const comparedFieldLabel = (
  paths: readonly string[],
  decoration: Decoration | undefined,
): string | null => {
  const [path] = paths;
  if (!path) return null;
  if (paths.length > 1) return 'another field';
  const fields = decoration?.labels?.fields ?? {};
  const entry = Object.entries(fields).find(([key]) => key === path || key.endsWith(`.${path}`));
  return entry?.[1]?.label ?? path;
};
