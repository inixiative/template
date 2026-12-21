/**
 * @atlas
 * @kind utils
 * @uses primitive:shared
 */
import {
  BRACKET_FIELD_REFERENCE_SEGMENT,
  BRACKET_NUMBER_SEGMENT,
  BRACKET_SYMBOL_SEGMENT,
  type BracketFieldReference,
  castBracketNumber,
  castBracketSymbol,
  FORBIDDEN_BRACKET_SEGMENTS,
  isBracketFieldReference,
} from '@template/shared/bracketQuery';

export type BracketQueryPrimitive = string | number | boolean | null;
export type BracketQueryLeaf = BracketQueryPrimitive | BracketFieldReference;
export type BracketQueryValue = BracketQueryLeaf | BracketQueryLeaf[] | BracketQueryRecord;
export type BracketQueryRecord = {
  [key: string]: BracketQueryValue | undefined;
};

export const isBracketQueryRecord = (value: unknown): value is BracketQueryRecord =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !isBracketFieldReference(value);

type BracketMarker = 'symbol' | 'number' | 'fieldReference';

const bracketMarkerOf = (segment: string | undefined): BracketMarker | undefined => {
  if (segment === BRACKET_SYMBOL_SEGMENT) return 'symbol';
  if (segment === BRACKET_NUMBER_SEGMENT) return 'number';
  if (segment === BRACKET_FIELD_REFERENCE_SEGMENT) return 'fieldReference';
  return undefined;
};

const castMarkedValue = (
  marker: BracketMarker | undefined,
  decoded: string,
): BracketQueryLeaf | undefined => {
  if (marker === 'symbol') return castBracketSymbol(decoded);
  if (marker === 'number') return castBracketNumber(decoded);
  // Emit `{ $field }` verbatim so malformed `[@]` tokens flow post-auth to `buildWhereClause`
  // and fail closed with HTTP 400 instead of silently dropping or throwing pre-auth.
  if (marker === 'fieldReference') return { $field: decoded };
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
    if (rawKeys.some((segment) => FORBIDDEN_BRACKET_SEGMENTS.has(segment) || segment === '$field'))
      continue;

    // A trailing marker segment types the leaf value: `[:]` = symbol (null/boolean),
    // `[$]` = number, `[@]` = same-model field reference (`{ $field }`). Drop the marker
    // from the key path and cast the value below.
    const lastSegment = rawKeys[rawKeys.length - 1];
    const marker = bracketMarkerOf(lastSegment);
    const keys = marker ? rawKeys.slice(0, -1) : rawKeys;
    if (keys.length < 1) continue;

    let current: BracketQueryRecord = result;
    for (let i = 0; i < keys.length - 1; i++) {
      const currentValue = current[keys[i]];
      if (!isBracketQueryRecord(currentValue)) {
        current[keys[i]] = {};
      }
      current = current[keys[i]] as BracketQueryRecord;
    }

    // URLSearchParams already percent-decodes and converts `+` -> ' ' per the
    // WHATWG URL Standard; a second decodeURIComponent would throw on any literal
    // `%` in the value ("50%off") and re-space literal `+` ("a+b@x.com").
    const decoded = value.trim();
    // Cast marked tokens through the allowlist (no eval); a `[:]`/`[$]` marker whose value
    // doesn't cast is malformed — skip the leaf rather than silently storing the raw string.
    // `=== undefined` so the valid null symbol survives.
    const cast = castMarkedValue(marker, decoded);
    if (marker && cast === undefined) continue;
    const decodedValue: BracketQueryLeaf = cast !== undefined ? cast : decoded;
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

    current[leafKey] = [existingValue as BracketQueryLeaf, decodedValue];
  }

  return result;
};
