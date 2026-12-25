# INFRA-043 — A declared tag on a lens source, passed through `toSourceQueries`

**Status:** 🆕 Not Started · **Line:** INFRA · **Priority:** Low · **Related:** INFRA-024

## Context

An app can read every lens source through one function. Most sources run the default executor (a
DISTINCT query, cached briefly). A source with many values, such as custom field values, is better
served from a rolling dictionary cache. Choosing the executor needs to know which source a query is.
Without a tag, that is worked out after the fact, by matching the compiled query's model and field
names against a table.

That is a syntactic proxy for a fact the lens declaration already knows. Rename a field, or declare a
second source on the same model, and the match silently picks the wrong executor.

## Shape

- `SourceSpec` gains an optional `tag: string`.
- `toSourceQueries` copies it onto the `SourceQuery`; `materializeSourceQuery` copies it onto
  `SourceValues`. The engine never reads it.
- Composition: a child narrowing inherits a parent's tag and may not change it (`validateNarrowing`
  issue), so routing cannot drift between layers.

The caller keeps the routing table (`tag → executor`). Caching and Redis stay out of the engine.

## Note

Aron ruled on 2026-10-21 to keep the tag local to the app until a second consumer needed it. On
2026-10-26 he asked for this ticket, because the tag fits better in the engine. The template's builder surface (INFRA-017) is the likely second consumer.

## Definition of done

- `tag` on `SourceSpec`, carried to `SourceQuery` and `SourceValues`, with a narrowing test.
- Consumers declare tags in their lenses, with no table that matches on model and field names.
