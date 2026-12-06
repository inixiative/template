/**
 * @atlas
 * @kind utils
 * @uses primitive:shared
 */
import {
  BRACKET_NUMBER_SEGMENT,
  BRACKET_SYMBOL_SEGMENT,
  castBracketNumber,
  castBracketSymbol,
} from '@template/shared/bracketQuery';

export type BracketQueryPrimitive = string | number | boolean | null;
export type BracketQueryValue =
  | BracketQueryPrimitive
  | BracketQueryPrimitive[]
  | BracketQueryRecord;
export type BracketQueryRecord = {
  [key: string]: BracketQueryValue | undefined;
};

// Segments that resolve to an existing prototype member on a plain object. Walking into one lets
// a crafted `?x[__proto__][y]=1` write onto Object.prototype (an own `{}` never overwrites it, so
// the walk descends into the prototype and the leaf assignment pollutes it, poisoning every later
// request in the process). Any path touching one is rejected whole — it names no real field.
const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

type BracketMarker = 'symbol' | 'number';

const bracketMarkerOf = (segment: string | undefined): BracketMarker | undefined => {
  if (segment === BRACKET_SYMBOL_SEGMENT) return 'symbol';
  if (segment === BRACKET_NUMBER_SEGMENT) return 'number';
  return undefined;
};

const castMarkedValue = (marker: BracketMarker | undefined, decoded: string) => {
  if (marker === 'symbol') return castBracketSymbol(decoded);
  if (marker === 'number') return castBracketNumber(decoded);
  return undefined;
};

export const parseBracketNotation = (url: string): BracketQueryRecord => {
  const params = new URLSearchParams(url.split('?')[1] || '');
  const result: BracketQueryRecord = {};

  for (const [key, value] of params.entries()) {
    const bracketMatch = key.match(/^([^[]+)(\[[^\]]+\])+$/);
    if (!bracketMatch) continue;

    const rawKeys = key.match(/[^[\]]+/g);
    if (!rawKeys || rawKeys.length < 2) continue;
    if (rawKeys.some((segment) => FORBIDDEN_SEGMENTS.has(segment))) continue;

    // A trailing marker segment types the leaf value: `[:]` = symbol (null/boolean),
    // `[$]` = number. Drop the marker from the key path and cast the value below.
    const lastSegment = rawKeys[rawKeys.length - 1];
    const marker = bracketMarkerOf(lastSegment);
    const keys = marker ? rawKeys.slice(0, -1) : rawKeys;
    if (keys.length < 1) continue;

    let current: BracketQueryRecord = result;
    for (let i = 0; i < keys.length - 1; i++) {
      const currentValue = current[keys[i]];
      if (
        typeof currentValue !== 'object' ||
        currentValue === null ||
        Array.isArray(currentValue)
      ) {
        current[keys[i]] = {};
      }
      current = current[keys[i]] as BracketQueryRecord;
    }

    // URLSearchParams already percent-decodes and converts `+` -> ' ' per the
    // WHATWG URL Standard; a second decodeURIComponent would throw on any literal
    // `%` in the value ("50%off") and re-space literal `+` ("a+b@x.com").
    const decoded = value.trim();
    // Cast marked tokens through the allowlist (no eval); a marker whose value
    // doesn't cast is malformed — skip the leaf rather than silently storing the
    // raw string. `=== undefined` so the valid null symbol survives.
    const cast = castMarkedValue(marker, decoded);
    if (marker && cast === undefined) continue;
    const decodedValue: BracketQueryPrimitive = cast !== undefined ? cast : decoded;
    const leafKey = keys[keys.length - 1];
    const existingValue = current[leafKey];

    if (existingValue === undefined) {
      current[leafKey] = decodedValue;
      continue;
    }

    if (Array.isArray(existingValue)) {
      existingValue.push(decodedValue);
      continue;
    }

    current[leafKey] = [existingValue as BracketQueryPrimitive, decodedValue];
  }

  return result;
};
