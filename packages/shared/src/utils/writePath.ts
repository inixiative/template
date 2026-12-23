/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { pathSegments } from '@inixiative/json-rules';

const UNSAFE_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
const ARRAY_INDEX_SEGMENT = /^(?:0|[1-9]\d*)$/;

export const writePath = (target: Record<string, unknown>, path: string, value: unknown): void => {
  if (!path) return;
  const segments = pathSegments(path);
  let current: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i];
    if (UNSAFE_PATH_SEGMENTS.has(segment)) return;
    const next = Object.hasOwn(current, segment) ? current[segment] : undefined;
    if (next === null || typeof next !== 'object') {
      current[segment] = ARRAY_INDEX_SEGMENT.test(segments[i + 1]) ? [] : {};
    }
    current = current[segment] as Record<string, unknown>;
  }
  const leaf = segments[segments.length - 1];
  if (leaf !== undefined && !UNSAFE_PATH_SEGMENTS.has(leaf)) current[leaf] = value;
};
