# DB-008: Tune how close a fuzzy match has to be

**Status**: 🆕 Not Started
**Assignee**: Unassigned
**Priority**: Low
**Created**: 2026-12-22
**Updated**: 2026-12-22
**Related**: template #391 (`similar` and `wordSimilar`), `docs/claude/DATABASE.md` § Trigram Search Indexes

---

## Why this waits

Aron, 2026-12-22: no similarity thresholds for the MVP, "too much scope". `similar` and
`wordSimilar` use Postgres's defaults, and nothing in the repo sets them.

Bring it back when a real search misses names people expect to find.

## Problem

`pg_trgm` decides a match by two cut-offs: 0.3 for `similar` (`%`) and 0.6 for `wordSimilar`
(`<%`). The defaults are strict on short words: "Micheal" does not find "Michael".

## Before choosing a number

1. Take a route where people report misses, and collect the terms they typed with the rows they
   wanted.
2. Measure misses and false matches at several cut-offs on that data. About 0.5 for `wordSimilar`
   has worked elsewhere; it is a starting point, not an answer.
3. Measure the cost too: a lower cut-off makes the index pass more rows to score.

## Where the setting could live

One value for the whole app, in one place. The open question is how it reaches Postgres:

| Way | Catch |
|---|---|
| Connection startup options (`options: '-c pg_trgm.…'`) | Connection poolers such as PgBouncer may refuse startup options; check with the host first |
| `ALTER DATABASE … SET pg_trgm.…` | Works behind a pooler; needs a home in the managed DDL, and every environment must run it |
| `SET LOCAL` in the query's transaction | Works behind a pooler; puts every fuzzy search in a transaction |

#391 built the first way and took it out before merging: `git show e0173dbfa`.

## Done when

- The chosen cut-offs come with the measurement behind them.
- A test reads them back from a live connection.
