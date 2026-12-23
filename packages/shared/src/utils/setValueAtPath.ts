/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { pathSegments } from '@inixiative/json-rules';
import { hasUnsafePathSegment } from '@template/shared/utils/hasUnsafePathSegment';

export const setValueAtPath = (
  target: Record<string, unknown>,
  path: string,
  value: unknown,
): void => {
  const segments = path ? pathSegments(path) : [];
  if (!segments.length) {
    throw new Error(`Empty path "${path}"`);
  }
  if (hasUnsafePathSegment(path)) {
    throw new Error(`Unsafe path segment in "${path}"`);
  }
  let current: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i];
    const next = Object.hasOwn(current, segment) ? current[segment] : undefined;
    if (next === null || typeof next !== 'object') {
      current[segment] = {};
    }
    current = current[segment] as Record<string, unknown>;
  }
  current[segments[segments.length - 1]] = value;
};
