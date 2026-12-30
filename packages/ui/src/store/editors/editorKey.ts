/**
 * @atlas
 * @kind store
 * @partOf primitive:ui
 * @uses none
 */
export const EDITOR_DRAFT = Symbol('editorDraft');

export type EditorDiscriminator = Readonly<Record<string, string | null | undefined>>;

export type EditorKey<P extends string = string, RequireParty extends boolean = false> = {
  ownerKey: string;
  id: string | typeof EDITOR_DRAFT;
  discriminator?: EditorDiscriminator;
} & (RequireParty extends true ? { party: P } : { party?: P });

const normalizeDiscriminator = (
  discriminator?: EditorDiscriminator,
): [string, string | null][] | null => {
  if (!discriminator) return null;
  const pairs: [string, string | null][] = [];
  for (const [field, value] of Object.entries(discriminator)) {
    if (value === undefined) continue;
    if (!field.trim()) throw new Error('EditorKey: discriminator keys must be non-empty');
    if (typeof value === 'string' && !value.trim()) {
      throw new Error(`EditorKey: discriminator "${field}" must be non-empty or null`);
    }
    pairs.push([field, value]);
  }
  if (pairs.length === 0) return null;
  pairs.sort(([a], [b]) => a.localeCompare(b));
  return pairs;
};

export const editorKey = ({ ownerKey, id, party, discriminator }: EditorKey): string => {
  if (!ownerKey.trim()) throw new Error('EditorKey: ownerKey must be non-empty');
  if (id !== EDITOR_DRAFT && !id.trim()) {
    throw new Error('EditorKey: id must be non-empty or EDITOR_DRAFT');
  }
  if (party !== undefined && !party.trim()) throw new Error('EditorKey: party must be non-empty');
  return JSON.stringify([
    id === EDITOR_DRAFT ? 'draft' : 'record',
    ownerKey,
    id === EDITOR_DRAFT ? null : id,
    party ?? null,
    normalizeDiscriminator(discriminator),
  ]);
};
