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
  castBracketFieldReference,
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
export type ParsedBracketQuery = {
  readonly record: BracketQueryRecord;
  readonly errors: Readonly<Record<string, string>>;
};

export const isBracketQueryRecord = (value: unknown): value is BracketQueryRecord =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !isBracketFieldReference(value);

type BracketMarker = 'symbol' | 'number' | 'fieldReference';

const INVALID_MARKER_LABEL: Record<BracketMarker, string> = {
  symbol: 'symbol value',
  number: 'number value',
  fieldReference: 'field reference',
};

const bracketMarkerOf = (segment: string | undefined): BracketMarker | undefined => {
  if (segment === BRACKET_SYMBOL_SEGMENT) return 'symbol';
  if (segment === BRACKET_NUMBER_SEGMENT) return 'number';
  if (segment === BRACKET_FIELD_REFERENCE_SEGMENT) return 'fieldReference';
  return undefined;
};

const castMarkedValue = (marker: BracketMarker | undefined, decoded: string) => {
  if (marker === 'symbol') return castBracketSymbol(decoded);
  if (marker === 'number') return castBracketNumber(decoded);
  if (marker === 'fieldReference') return castBracketFieldReference(decoded);
  return undefined;
};

// Pure URL-to-record parser. Never throws so pre-auth middleware stays non-throwing;
// consumers (e.g. `searchFieldsFromContext`) inspect `errors[rootKey]` post-auth.
export const parseBracketQuery = (url: string): ParsedBracketQuery => {
  const params = new URLSearchParams(url.split('?')[1] || '');
  const record: BracketQueryRecord = {};
  const errors: Record<string, string> = Object.create(null);

  for (const [key, value] of params.entries()) {
    const bracketMatch = key.match(/^([^[]+)(\[[^\]]+\])+$/);
    if (!bracketMatch) continue;

    const rawKeys = key.match(/[^[\]]+/g);
    if (!rawKeys || rawKeys.length < 2) continue;
    if (rawKeys.some((segment) => FORBIDDEN_BRACKET_SEGMENTS.has(segment))) continue;

    const rootKey = rawKeys[0];
    if (rawKeys.includes('$field')) {
      errors[rootKey] ??=
        "Key segment '$field' is not allowed. Use the [@] marker for field references.";
      continue;
    }

    // A trailing marker segment types the leaf value: `[:]` = symbol (null/boolean),
    // `[$]` = number, `[@]` = same-model field reference (`{ $field }`). Drop the marker
    // from the key path and cast the value below.
    const lastSegment = rawKeys[rawKeys.length - 1];
    const marker = bracketMarkerOf(lastSegment);
    const keys = marker ? rawKeys.slice(0, -1) : rawKeys;
    if (keys.length < 1) continue;

    // URLSearchParams already percent-decodes and converts `+` -> ' ' per the
    // WHATWG URL Standard; a second decodeURIComponent would throw on any literal
    // `%` in the value ("50%off") and re-space literal `+` ("a+b@x.com").
    const decoded = value.trim();
    const cast = castMarkedValue(marker, decoded);

    // Cast marked tokens through the allowlist (no eval); any marker whose value doesn't
    // cast records an error on the root key and skips the entry before mutating `record`.
    // `=== undefined` so the valid null symbol survives.
    if (marker && cast === undefined) {
      errors[rootKey] ??= `Invalid ${INVALID_MARKER_LABEL[marker]} '${decoded}'.`;
      continue;
    }

    let current: BracketQueryRecord = record;
    for (let i = 0; i < keys.length - 1; i++) {
      const currentValue = current[keys[i]];
      if (!isBracketQueryRecord(currentValue)) {
        current[keys[i]] = {};
      }
      current = current[keys[i]] as BracketQueryRecord;
    }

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

  return { record, errors };
};
