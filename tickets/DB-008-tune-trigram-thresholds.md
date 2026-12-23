# DB-008: Tune how close a fuzzy match has to be

**Status**: 🆕 Not Started
**Assignee**: Unassigned
**Priority**: Low
**Created**: 2026-12-22
**Updated**: 2026-12-22
**Related**: template #391 (the `fuzzy` operator), `docs/claude/DATABASE.md` § Trigram Search Indexes

---

## Why this waits

Aron, 2026-12-22: no similarity thresholds for the MVP, "too much scope". `fuzzy`
uses Postgres's default, and nothing in the repo sets it.

Bring it back when a real search misses names people expect to find.

## Problem

`fuzzy` is Postgres's word similarity (`<%`), which counts a match at 0.6 or above. That is strict
on short words. Measured on 2026-12-22:

| Typed | Stored | Score | Found |
|---|---|---|---|
| Hamiltn | Alexander Hamilton | 0.75 | yes |
| phil@exmaple.com | phil@example.com | 0.62 | yes |
| acne corp | Acme Corp | 0.54 | no |
| Micheal | Michael | 0.50 | no |
| Jon | John | 0.50 | no |
| Hamilton | Hampton | 0.42 | no, rightly |
| Smtih | Smith | 0.33 | no |

#391 first had a second operator for whole-value similarity (`%`). It catches "Micheal" for a bare
"Michael", but it also takes Hampton for Hamilton, and nobody would know which of the two to pick,
so `fuzzy` is the only one.

## Before choosing a number

1. Take a route where people report misses, and collect the terms they typed with the rows they
   wanted.
2. Measure misses and false matches at several cut-offs on that data. About 0.5 has
   worked elsewhere; it is a starting point, not an answer.
3. Measure the cost too: a lower cut-off makes the index pass more rows to score.

## Where the setting could live

One value for the whole app, in one place. The open question is how it reaches Postgres:

| Way | Catch |
|---|---|
| Connection startup options (`options: '-c pg_trgm.…'`) | Connection poolers such as PgBouncer may refuse startup options; check with the host first |
| `ALTER DATABASE … SET pg_trgm.…` | Works behind a pooler; needs a home in the managed DDL, and every environment must run it |
| `SET LOCAL` in the query's transaction | Works behind a pooler; puts every fuzzy search in a transaction |

#391 built the first way and took it out before merging: commit `e0173dbfa` in that PR.

## Done when

- The chosen cut-off comes with the measurement behind it.
- A test reads it back from a live connection.
