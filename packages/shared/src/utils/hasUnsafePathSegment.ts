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

export const hasUnsafePathSegment = (path: string): boolean =>
  pathSegments(path).some((segment) => UNSAFE_PATH_SEGMENTS.has(segment));
