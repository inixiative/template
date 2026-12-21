/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import {
  BRACKET_FIELD_REFERENCE_SEGMENT,
  BRACKET_NUMBER_SEGMENT,
  BRACKET_SYMBOL_SEGMENT,
  bracketFieldReferenceToken,
  bracketNumberToken,
  bracketSymbolToken,
  isBracketFieldReference,
  isBracketNumber,
  isBracketSymbol,
} from '@template/shared/bracketQuery/symbols';

export const serializeBracketQuery = (
  obj: Record<string, unknown>,
  prefix = '',
): URLSearchParams => {
  const params = new URLSearchParams();
  // Typed leaf encoding, shared by bare values and array items. Numbers are only
  // marked when nested — top-level scalars (page, pageSize) must stay plain params
  // (hey-api-default-compatible, zod-coerced server-side), not move into the
  // bracketQuery record.
  const appendLeaf = (key: string, val: unknown) => {
    if (isBracketFieldReference(val)) {
      params.append(`${key}[${BRACKET_FIELD_REFERENCE_SEGMENT}]`, bracketFieldReferenceToken(val));
    } else if (isBracketSymbol(val)) {
      params.append(`${key}[${BRACKET_SYMBOL_SEGMENT}]`, bracketSymbolToken(val));
    } else if (isBracketNumber(val) && key.includes('[')) {
      params.append(`${key}[${BRACKET_NUMBER_SEGMENT}]`, bracketNumberToken(val));
    } else if (val !== undefined) {
      params.append(key, String(val));
    }
  };
  const append = (key: string, val: unknown) => {
    if (Array.isArray(val)) {
      // Scalars repeat the key (an `in` list); objects take an index, because the parse merges
      // repeated keys and combinator siblings would collapse into one another without it.
      val.forEach((item, index) => {
        if (item !== null && typeof item === 'object' && !isBracketFieldReference(item)) {
          append(`${key}[${index}]`, item);
        } else {
          appendLeaf(key, item);
        }
      });
    } else if (val !== null && typeof val === 'object' && !isBracketFieldReference(val)) {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        append(`${key}[${k}]`, v);
      }
    } else {
      appendLeaf(key, val);
    }
  };
  for (const [k, v] of Object.entries(obj)) {
    append(prefix ? `${prefix}[${k}]` : k, v);
  }
  return params;
};
