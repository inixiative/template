/**
 * @atlas
 * @kind utils
 * @uses primitive:shared
 */
import { own } from '@inixiative/field-map';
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

export const isBracketQueryPrimitive = (v: unknown): v is BracketQueryPrimitive =>
  typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null;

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
  // Emit `{ $field }` verbatim so `searchToPrismaWhere` / `bracketFieldReferenceToPrismaFieldReference` validates the token
  // with field-path context and rejects malformed or disallowed references with HTTP 400.
  [BRACKET_FIELD_REFERENCE_SEGMENT]: {
    label: 'field reference',
    cast: (decoded) => ({ $field: decoded }),
  },
};

const VALID_BRACKET_KEY_PATTERN = /^[^[\]]+(?:\[[^[\]]+\])+$/;

export const parseBracketNotation = (url: string, rootKey?: string): BracketQueryRecord => {
  const queryStart = url.indexOf('?');
  const params = new URLSearchParams(queryStart === -1 ? '' : url.slice(queryStart + 1));
  const result: BracketQueryRecord = {};

  for (const [key, value] of params.entries()) {
    const firstBracketIndex = key.search(/[[\]]/);
    if (firstBracketIndex === -1) continue;

    const root = key.slice(0, firstBracketIndex);
    if (rootKey !== undefined && root !== rootKey) continue;

    if (!VALID_BRACKET_KEY_PATTERN.test(key)) {
      throw makeError({
        status: 400,
        message: `Invalid query parameter '${key}' in '${root || key}'.`,
      });
    }

    const rawKeys = key.match(/[^[\]]+/g) as string[];
    const forbiddenSegment = rawKeys.find((segment) => FORBIDDEN_BRACKET_SEGMENTS.has(segment));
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
    const marker = own(BRACKET_MARKERS, lastSegment);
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
      const segment = keys[i];
      const currentValue = own(current, segment);
      if (currentValue === undefined) {
        current[segment] = {};
      } else if (!isBracketQueryRecord(currentValue)) {
        throw makeError({
          status: 400,
          message: `Conflicting query parameter path '${keys.slice(0, i + 1).join('.')}' in '${rawKeys[0]}'.`,
        });
      }
      current = current[segment] as BracketQueryRecord;
    }

    const leafKey = keys[keys.length - 1];
    const existingValue = own(current, leafKey);

    if (existingValue === undefined) {
      current[leafKey] = decodedValue;
      continue;
    }

    if (isBracketQueryRecord(existingValue)) {
      throw makeError({
        status: 400,
        message: `Conflicting query parameter path '${keys.join('.')}' in '${rawKeys[0]}'.`,
      });
    }

    if (Array.isArray(existingValue)) {
      existingValue.push(decodedValue);
      continue;
    }

    current[leafKey] = [existingValue as BracketQueryLeaf, decodedValue];
  }

  return result;
};
