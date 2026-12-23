# AUTH-015 — List access down a tree

**Status:** 🆕 Not Started · **Line:** AUTH · **Priority:** Medium · **Related:** AUTH-011, AUTH-014, INFRA-026 (recursive inheritance), PR #391 (`prisma-raw-where`), `@inixiative/permissions` `src/core/admittedRecords/reflectRecords.ts`

## Context

Aron, 2026-12-22: "At any point of the things that you have access to, you could see the access from that position."

A rule can follow its own relation: a folder is readable if you own it, or if you can read its parent. In `@inixiative/permissions`:

- **One record:** `makeRebacCheck` walks up the parents and answers correctly.
- **A list:** `makeRebacAdmittedRecords` throws `ReflectionRefusal('cycle')`, because a Prisma or json-rules condition has a fixed depth and a tree does not. An app cannot ask "which folders can this person read".

The template avoids this today by storing the answer: `ArtifactAncestor` flattens the tree, and `ArtifactEffectivePermission` flattens the grants over it (AUTH-014).

## The idea

Rules are positive, so access only ever flows down the relation. The full list is therefore two conditions the engine can already reflect separately:

- **Seed:** the records admitted without the recursive arm. These are the positions you hold access from.
- **Step:** what a child must satisfy, besides having an admitted parent.

```sql
WITH RECURSIVE reach AS (
  SELECT id FROM "Folder" WHERE <seed>
  UNION
  SELECT child.id FROM "Folder" child JOIN reach ON child."parentId" = reach.id WHERE <step>
)
SELECT id FROM reach
```

`UNION` (not `UNION ALL`) ends the walk if the data loops.

Probed on 2026-12-22 against permissions 1.4.0 and Postgres 18, with 40 random trees of 60 folders. Two rules, "owned, or the parent is readable" and the same rule with `open` required at every level, gave the same answer as `makeRebacCheck` on all 4,800 checks. The SQL was written by hand; generating it is this ticket.

## Work

- [ ] **permissions:** where the only cycle is an action reaching itself through one to-one relation, return `{ seed, step, relation }` instead of refusing. Every other cycle still throws.
- [ ] **template:** compile that into the query. It needs raw SQL inside a Prisma `where`, which is what #391 adds.
- [ ] Parity test: list against `makeRebacCheck` on random trees, including a loop in the data and a condition required at every level.
- [ ] Measure on a deep tree and a wide one before replacing any stored table.

## Open questions

- **Stored ancestors or a recursive query?** Joining `ArtifactAncestor` keeps the result an ordinary condition, so it still paginates and combines like any other filter. It cannot express a condition required at every level, because an ancestor row does not say what lies between. Is supporting both worth it?
- **Mutual recursion** (`Folder.read` → `Space.read` → `Folder.read`) needs one recursive query over two tables. Refuse it in the first version?
- **Who can reach this record?** (`makeRebacAdmittedActors`) is the same walk upward. Same ticket or the next one?
- If this works, does `ArtifactEffectivePermission` go (AUTH-014)?
