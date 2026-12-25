/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import type { ScalarType } from '@inixiative/field-map';

/**
 * The reserved `{{system.*}}` token surface — the one list both the resolver and any authoring picker
 * read. Pure data, kept apart from the renderer so a browser bundle can import it without dragging the
 * render path in. A second hand-kept copy drifts silently: an offered token nothing resolves ships as
 * literal `{{…}}` text in a delivered email.
 *
 * `kind` is the type badge a picker shows, in the same vocabulary the lens uses for real columns.
 */
export type SystemToken = {
  name: string;
  kind: ScalarType;
};

export const SYSTEM_TOKENS = [
  /** A human-readable date for body copy (not a machine timestamp), in the render's locale. */
  { name: 'now', kind: 'DateTime' },
  /** The current year — a copyright line, mostly. */
  { name: 'year', kind: 'Int' },
  /** The platform's name (`PROJECT_NAME`, starting with a capital letter). */
  { name: 'platformName', kind: 'String' },
  /** The web app's base URL (`WEB_URL`), for links. */
  { name: 'webUrl', kind: 'String' },
] as const satisfies readonly SystemToken[];

/** Literal union of the names, so the resolver map is typed exhaustively over this list: a token added
 * here without a resolver is a type error, not an email that ships `{{system.whatever}}` to a customer. */
export type SystemTokenName = (typeof SYSTEM_TOKENS)[number]['name'];
