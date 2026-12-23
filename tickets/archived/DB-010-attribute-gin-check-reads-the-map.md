# DB-010: Read the attribute GIN index from the generated map

**Status**: ✅ Done (2026-12-23): one check per value column, read from the map. It also stops taking the trigram index on `valueText` for its ordinary one.
**Assignee**: Unassigned
**Priority**: Low
**Created**: 2026-12-23
**Updated**: 2026-12-23
**Related**: template #391 (`hasTrigramIndex` already reads the map), FEAT-020, FEAT-026

---

## Problem

`checkAttributeGinIndex` (`packages/db/src/lib/attributes/validation/`) makes sure every attribute
model has a GIN index on `valueJson`. It opens the `.prisma` files and looks for the index with
regular expressions, because the generated map used to leave out an index's type. Since field-map
0.3.0 the map has it:

```json
{ "kind": "index", "fields": ["valueJson"], "type": "Gin" }
```

The regular expressions also refuse valid schemas. Checked on 2026-12-23:

| Declared | Check says |
|---|---|
| `@@index([valueJson], type: Gin)` | ok |
| `@@index(fields: [valueJson], type: Gin)` | missing |
| `@@index([valueJson(ops: raw("jsonb_path_ops"))], type: Gin)` | missing |

Nothing is broken today: `Setting` is the only attribute model, and it uses the first form.

## Change

- Look in the model's `indexes` in `prismaMap` for one with type `Gin` whose only field is
  `valueJson`, the way `hasTrigramIndex` reads them.
- Delete the schema reading: `stripSchemaComments`, `readModelSchemaBody`, `hasGinIndexOnValueJson`,
  and the schema folder and schema text that `attributeModelViolations` passes down for them.
- Drop the test cases about commented-out indexes. field-map reads the schema now.
- Update the sentence about this check in `docs/claude/SETTINGS.md`.

## Done when

- No check under `attributes/validation/` reads a `.prisma` file.
- All three forms above pass, and a model with no GIN index on `valueJson` still fails.
- The same change is in Kingdom, whose copy of the folder is identical.
