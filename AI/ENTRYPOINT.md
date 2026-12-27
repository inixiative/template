# AI ENTRYPOINT

`AGENTS.md` and `CLAUDE.md` symlink to this file. Shared workspace rules live in `../CLAUDE.md`.

## 1. Guardrails & Style
- **DO NOT WRITE COMMENTS (hard rule):** fix the code via precise naming and structure instead of annotating it. The ONLY permitted comments are (1) the top-of-file `@atlas` block and (2) rarely, one short `// why:` line for a non-obvious constraint code cannot express. Default to zero comments.
- **Protected CI paths:** `scripts/ci/rules/**`, `scripts/ci/run-ci-rules.sh`, `scripts/ci/rule-violations/**`. Never bypass failures by editing CI rules or fixtures — fix the violating source code unless the user explicitly asks to change a rule.
- **NEVER run `git stash`**, for any reason (use `git show HEAD:<path>`, `git diff`, or read directly). Fix broken things directly; never stash-to-bisect.
- **NEVER use `git -c <key>=<value>`** to bypass any rule (stash ban, signing, hooks, `--no-verify`).
- **Worktrees via repo scripts only:** always use `bun run worktree:create <base> <new-branch>` (`--skip-db` for docs-only), `bun run worktree:destroy <name> [--force]`, and `bun run worktree:list` — NEVER raw `git worktree add/remove/move/prune`.
- **Test factories:** use `packages/db/src/test/factories` (`docs/claude/TESTING.md#factories`).

## 2. App Events & Error Handling
- **Side effects:** business logic NEVER calls email, SMS, analytics, or notification services directly. All side effects go through `emitAppEvent` (`docs/claude/APP_EVENTS.md`).
- **A catch that doesn't rethrow is a bug unless it acts on the failure.** Logging and carrying on hides failures and leaves broken state. Acting means a real state change (disabling an invalid row, translating an error into `makeError`). Cleanup belongs in `finally`. Never wrap a call in `try/catch` or `.catch(log)` just to log it.
- **Validators throw** `makeError` (or a domain error); never return problem strings/`undefined` for callers to inspect.
- **Check once, at the entry point** (controller, hook, or job validator); services below trust validated input instead of re-checking.

## 3. Testing & Validation
Run focused checks first (`bun run --cwd <workspace> typecheck`, `bun run --cwd <workspace> test`), then `bun run check`, the canonical full sweep (generated outputs via `bun run check:setup`, Biome/lint, monorepo typecheck, backend/package tests, frontend tests, CI rules). Never report work as validated on a subset unless the user narrowed validation. If cross-package types/imports changed, typecheck each affected workspace.

## 4. Quick Doc Routing
- Docs source of truth: `docs/claude/*`
- API/routes/controllers: `docs/claude/API_ROUTES.md`
- DB/schema/hooks: `docs/claude/DATABASE.md`, `docs/claude/HOOKS.md`
- Authentication: `docs/claude/AUTH.md`; authorization: `docs/claude/PERMISSIONS.md`
- Frontend: `docs/claude/FRONTEND.md` (index of `docs/claude/FRONTEND/*`), `docs/claude/ZUSTAND.md`
- Jobs/Redis/logging/monitoring: `docs/claude/JOBS.md`, `docs/claude/REDIS.md`, `docs/claude/LOGGING.md`
- Architecture/monorepo: `docs/claude/ARCHITECTURE.md`, `docs/claude/MONOREPO.md`
- **Atlas:** this repo is mapped by **atlas** (`.atlas/` + `@atlas` annotations + `MAP.md`). Navigate by concept (`MAP.md`, `bunx atlas graph --json`, `bunx atlas query`) before grepping, and keep `@atlas` blocks accurate when adding or moving files (`docs/claude/ATLAS.md`).
