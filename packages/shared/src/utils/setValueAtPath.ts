/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { pathSegments } from '@inixiative/json-rules';

export const UNSAFE_PATH_SEGMENTS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

const ARRAY_INDEX_SEGMENT = /^(?:0|[1-9]\d*)$/;

export const setValueAtPath = (
  target: Record<string, unknown>,
  path: string,
  value: unknown,
): void => {
  if (!path) return;
  const segments = pathSegments(path);
  if (!segments.length) return;
  if (segments.some((segment) => UNSAFE_PATH_SEGMENTS.has(segment))) {
    throw new Error(`Unsafe path segment in "${path}"`);
  }
  let current: Record<string, unknown> = target;
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i];
    const next = Object.hasOwn(current, segment) ? current[segment] : undefined;
    if (next === null || typeof next !== 'object') {
      current[segment] = ARRAY_INDEX_SEGMENT.test(segments[i + 1]) ? [] : {};
    }
    current = current[segment] as Record<string, unknown>;
  }
  current[segments[segments.length - 1]] = value;
};
