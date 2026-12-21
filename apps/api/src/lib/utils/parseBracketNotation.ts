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
import { makeError } from '#/lib/errors';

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

type BracketMarker = {
  readonly label: string;
  readonly cast: (decoded: string) => BracketQueryLeaf | undefined;
};

const BRACKET_MARKERS: Record<string, BracketMarker> = {
  [BRACKET_SYMBOL_SEGMENT]: { label: 'symbol', cast: castBracketSymbol },
  [BRACKET_NUMBER_SEGMENT]: { label: 'number', cast: castBracketNumber },
  // Emit `{ $field }` verbatim so `buildWhereClause` / `fieldReference.ts` validates the token
  // with field-path context and rejects malformed or disallowed references with HTTP 400.
  [BRACKET_FIELD_REFERENCE_SEGMENT]: {
    label: 'field reference',
    cast: (decoded) => ({ $field: decoded }),
  },
};

export const parseBracketNotation = (url: string, rootKey?: string): BracketQueryRecord => {
  const params = new URLSearchParams(url.split('?')[1] || '');
  const result: BracketQueryRecord = {};

  for (const [key, value] of params.entries()) {
    const bracketMatch = key.match(/^([^[]+)(\[[^\]]+\])+$/);
    if (!bracketMatch) continue;

    const rawKeys = key.match(/[^[\]]+/g);
    if (!rawKeys || rawKeys.length < 2) continue;
    if (rootKey !== undefined && rawKeys[0] !== rootKey) continue;

    const forbiddenSegment = rawKeys.find(
      (segment) => FORBIDDEN_BRACKET_SEGMENTS.has(segment) || segment === '$field',
    );
    if (forbiddenSegment) {
      throw makeError({
        status: 400,
        message: `Invalid query parameter segment '${forbiddenSegment}' in '${rawKeys[0]}'.`,
      });
    }

    // A trailing marker segment types the leaf value: `[:]` = symbol (null/boolean),
    // `[$]` = number, `[@]` = same-model field reference (`{ $field }`). Drop the marker
    // from the key path and cast the value below before mutating `result`.
    const lastSegment = rawKeys[rawKeys.length - 1];
    const marker = Object.hasOwn(BRACKET_MARKERS, lastSegment)
      ? BRACKET_MARKERS[lastSegment]
      : undefined;
    const keys = marker ? rawKeys.slice(0, -1) : rawKeys;

    // URLSearchParams already percent-decodes and converts `+` -> ' ' per the
    // WHATWG URL Standard; a second decodeURIComponent would throw on any literal
    // `%` in the value ("50%off") and re-space literal `+` ("a+b@x.com").
    const decoded = value.trim();
    const cast = marker ? marker.cast(decoded) : undefined;
    if (marker && cast === undefined) {
      throw makeError({
        status: 400,
        message: `Invalid ${marker.label} value '${decoded}' in '${rawKeys[0]}'.`,
      });
    }
    const decodedValue: BracketQueryLeaf = cast !== undefined ? cast : decoded;

    let current: BracketQueryRecord = result;
    for (let i = 0; i < keys.length - 1; i++) {
      const currentValue = current[keys[i]];
      if (!isBracketQueryRecord(currentValue)) {
        current[keys[i]] = {};
      }
      current = current[keys[i]] as BracketQueryRecord;
    }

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
