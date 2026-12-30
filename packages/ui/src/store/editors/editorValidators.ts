/**
 * @atlas
 * @kind utils, store
 * @partOf primitive:ui
 * @uses none
 */
import { encryptedKeyNamesForModel } from '@template/db/lib/encryption/registry';
import {
  PolymorphismRegistry,
  polymorphicPartiesOf,
} from '@template/db/registries/falsePolymorphism';
import { sensitiveFieldsOf } from '@template/db/registries/sensitiveFields';
import { type EditorKey, editorKey } from '@template/ui/store/editors/editorKey';

export const forbiddenSecretFieldsFor = (
  model: string,
  extraSecretFields?: readonly string[],
): ReadonlySet<string> =>
  new Set([
    ...sensitiveFieldsOf(model),
    ...encryptedKeyNamesForModel(model),
    ...(extraSecretFields ?? []),
  ]);

const throwSecretFieldError = (editorName: string, fieldPath: string): never => {
  throw new Error(
    `Editor "${editorName}": field "${fieldPath}" is marked secret/sensitive and must live in local React state, not Zustand`,
  );
};

export const validateNoSecretFields = (
  editorName: string,
  value: unknown,
  forbidden: ReadonlySet<string>,
  path = '',
  seen = new WeakSet<object>(),
): void => {
  if (forbidden.size === 0 || value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      validateNoSecretFields(editorName, value[i], forbidden, `${path}[${i}]`, seen);
    }
    return;
  }

  if (value instanceof Map) {
    for (const [entryKey, entryValue] of value.entries()) {
      const entryPath = path ? `${path}.${String(entryKey)}` : String(entryKey);
      if (typeof entryKey === 'string' && forbidden.has(entryKey)) {
        throwSecretFieldError(editorName, entryPath);
      }
      validateNoSecretFields(editorName, entryKey, forbidden, path, seen);
      validateNoSecretFields(editorName, entryValue, forbidden, entryPath, seen);
    }
  } else if (value instanceof Set) {
    let i = 0;
    for (const item of value) {
      validateNoSecretFields(editorName, item, forbidden, `${path}[${i}]`, seen);
      i += 1;
    }
  } else if (value instanceof URLSearchParams || value instanceof FormData) {
    for (const [entryKey, entryValue] of value.entries()) {
      const entryPath = path ? `${path}.${entryKey}` : entryKey;
      if (forbidden.has(entryKey)) throwSecretFieldError(editorName, entryPath);
      validateNoSecretFields(editorName, entryValue, forbidden, entryPath, seen);
    }
  }

  for (const [field, fieldValue] of Object.entries(value)) {
    const fieldPath = path ? `${path}.${field}` : field;
    if (forbidden.has(field)) throwSecretFieldError(editorName, fieldPath);
    validateNoSecretFields(editorName, fieldValue, forbidden, fieldPath, seen);
  }
};

export const makeEditorKeySerializer = <P extends string, R extends boolean>(
  editorName: string,
  model: string,
): ((key: EditorKey<P, R>) => string) => {
  const modelParties: readonly string[] =
    model in PolymorphismRegistry
      ? polymorphicPartiesOf(model as keyof typeof PolymorphismRegistry)
      : [];
  const requiresParty = modelParties.some((party) => party !== 'owner');
  const allowedParties = modelParties.length > 0 ? new Set(modelParties) : null;

  return (key: EditorKey<P, R>): string => {
    if (requiresParty && !key.party) {
      throw new Error(
        `Editor "${editorName}": party is required for ${model} (${modelParties.join(' | ')})`,
      );
    }
    if (key.party !== undefined && allowedParties && !allowedParties.has(key.party)) {
      throw new Error(
        `Editor "${editorName}": invalid party "${key.party}" for ${model} (${modelParties.join(' | ')})`,
      );
    }
    return editorKey(key);
  };
};
