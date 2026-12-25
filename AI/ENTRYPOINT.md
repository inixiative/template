# AI ENTRYPOINT

Canonical instructions for all coding agents in this repository.
`AGENTS.md` and `CLAUDE.md` symlink to this file. Shared workspace rules live in `../CLAUDE.md`.

## What This Repository Is

A full SaaS foundation you start a product from and own, like shadcn for the whole backend (~212k lines of TypeScript across 4 apps and 6 shared packages, ~280 OpenAPI/SDK-generating route modules, ~533 test files, and `docs/claude/`). Assume other code depends on its core subsystems before changing them:

- **RBAC, ABAC and ReBAC in one check** (`@inixiative/permissions`): relationship-walking access checks over the real data graph.
- **One rules AST, three targets:** the same serializable condition runs in memory, as a Prisma query, or as SQL `WHERE`.
- **Contract-generating routes:** `makeController()` exposes only declared responders and validates payloads against the spec at runtime.
- **One error envelope:** `makeError()` produces a standard body with guidance and request correlation.
- **Field-level encryption** (with scheduled key rotation) and **multi-tenancy** enforced in both query and permission layers across user, organization, and space scopes.

Consult `COMPARISONS.md` and `FEATURES.md` before assuming something is missing; it is usually already built and documented.

## 1. Purpose, Style, and Guardrails

**This is a template, not a product.** Developer experience (DX) is the #1 priority — optimize naming, decomposition, and APIs for the next reader.

- **Naming matters:** rename misleading or generic names instead of leaving them.
- **DO NOT WRITE COMMENTS (hard rule):** fix the code via precise naming and structure instead of annotating it. The ONLY permitted comments are (1) the top-of-file `@atlas` block and (2) rarely, one short `// why:` line for a non-obvious constraint code cannot express. Default to zero comments.
- **One file, one concern:** split files that serve multiple consumers.
- **Protected CI paths:** `scripts/ci/rules/**`, `scripts/ci/run-ci-rules.sh`, `scripts/ci/rule-violations/**`. Never bypass failures by editing CI rules or fixtures — fix the violating source code unless the user explicitly asks to change a rule.
- **NEVER run `git stash`**, for any reason (use `git show HEAD:<path>`, `git diff`, or read directly). Fix broken things directly; never stash-to-bisect.
- **NEVER use `git -c <key>=<value>`** to bypass any rule (stash ban, signing, hooks, `--no-verify`).
- **Worktrees via repo scripts only:** always use `bun run worktree:create <base> <new-branch>` (`--skip-db` for docs-only), `bun run worktree:destroy <name> [--force]`, and `bun run worktree:list` — NEVER raw `git worktree add/remove/move/prune`. The `bashMainCheckoutGuard` hook (`.claude/hooks/`) enforces this and blocks mutating commands in the main checkout once a session has used a worktree. See `.claude/skills/inixiative-worktrees/SKILL.md`.

## 2. Craft, Primitives, and Pattern Discovery

Full engineering principles live in `docs/claude/GREAT_PROGRAMMER.md`. Operational summary:

- **Understand the why & decompose first:** state the purpose before editing; separate concerns with independent lifecycles, owners, or change reasons.
- **Primitives as invariants — trace first, no cutouts, no parallel copies:** trace existing primitives before claiming one doesn't fit. Never add bypass flags/carve-outs (cutouts) or second implementations (parallel copies); if a primitive genuinely needs new semantics, change it at its own level.
- **Pattern discovery & primitive bridge:** inspect 2–3 similar modules before writing new code. Name the existing primitive (with path) for each concern touched (auth, permissions, DB, locks, jobs, events, errors), or prove why no bridge works before building anything new.
- **YAGNI in both directions:** do not invent adjacent scope (speculative fields, single-call wrappers, compat shims, empty barrels), and do not trim core completion on foundations. Surface real scope forks instead of deciding silently.
- **Verify before asserting:** reproduce every bug, regression, or subagent claim with a probe or test before reporting it; exhaust validation before caveating.
- **Review discipline:** plan semantic/architectural changes with plain prose + a concrete code specimen before coding (per `../CLAUDE.md`), and run the 5-pass `adversarials` suite (including `review-subtractor` on the plan and final diff) before pushing.
- **Test factories:** use `packages/db/src/test/factories` (`docs/claude/TESTING.md#factories`).

## 3. Monorepo Map

- Apps: `/apps/web`, `/apps/admin`, `/apps/superadmin`, `/apps/api`
- Packages: `/packages/db`, `/packages/shared`, `/packages/ui`, `/packages/sdk`, `/packages/permissions`, `/packages/email`
- Docs source of truth: `/docs/claude/*`

## 4. App Events & Side Effects

Business logic NEVER calls email, SMS, analytics, or notification services directly. All side effects go through `emitAppEvent`. Read `docs/claude/APP_EVENTS.md` before modifying the event system.

## 5. Core Engineering Standards

- Reuse existing utilities/types; keep logic single-source; remove stale duplication; avoid signature churn (prefer additive optional fields).
- Enforce auth, permission, and tenant boundaries by default; secrets are encrypted at rest and never returned in API responses; avoid `any`.
- **A catch that doesn't rethrow is a bug unless it acts on the failure.** Logging and carrying on hides failures and leaves broken state. Acting means a real state change (disabling an invalid row, translating an error into `makeError`). Cleanup belongs in `finally`. Never wrap a call in `try/catch` or `.catch(log)` just to log it.
- **Validators throw** `makeError` (or a domain error); never return problem strings/`undefined` for callers to inspect.
- **Check once, at the entry point** (controller, hook, or job validator); services below trust validated input instead of re-checking.

## 6. Imports, Exports, and Frontend

- **Imports:** `#/` inside apps, `@template/<pkg>/*` everywhere else, relative only in barrels (`docs/claude/MONOREPO.md#path-aliases`).
- **Frontend:** `docs/claude/FRONTEND.md#conventions`.

## 7. Testing and Validation

Run focused checks first (`bun run --cwd <workspace> typecheck`, `bun run --cwd <workspace> test`), then `bun run check`, the canonical full sweep (generated outputs via `bun run check:setup`, Biome/lint, monorepo typecheck, backend/package tests, frontend tests, CI rules). Never report work as validated on a subset unless the user narrowed validation. If cross-package types/imports changed, typecheck each affected workspace.

CI rule runner and fixtures: `docs/claude/SCRIPTS.md`.

## 8. Quick Doc Routing

- API/routes/controllers: `docs/claude/API_ROUTES.md`
- DB/schema/hooks: `docs/claude/DATABASE.md`, `docs/claude/HOOKS.md`
- Files, folders, sharing (artifacts, containers, grants, access): `docs/claude/ARTIFACTS.md`
- Authentication: `docs/claude/AUTH.md`; authorization: `docs/claude/PERMISSIONS.md`
- Frontend: `docs/claude/FRONTEND.md` (index of `docs/claude/FRONTEND/*`), `docs/claude/ZUSTAND.md`
- Flows (short-lived guided walks through app pages, server-checked steps): `docs/claude/FLOWS.md`
- Settings & Attribute model capability: `docs/claude/SETTINGS.md`
- Billing (fiat billing accounts, resources, governance, adapters, webhooks): `docs/claude/BILLING.md`
- Jobs/Redis/logging/monitoring: `docs/claude/JOBS.md`, `docs/claude/REDIS.md`, `docs/claude/LOGGING.md`
- Concurrency (serialized queue, locks, parallel caps): `docs/claude/CONCURRENCY.md`
- App events: `docs/claude/APP_EVENTS.md`; email/messaging: `docs/claude/COMMUNICATIONS.md`
- Adapter modules (storage, errorReporter, email client, etc.): `docs/claude/ADAPTERS.md`
- Init script work: read `docs/claude/INIT_SCRIPT_PATTERNS.md` first
- Scripts/tooling/env: `docs/claude/SCRIPTS.md`, `docs/claude/ENVIRONMENTS.md`, `docs/claude/DEVELOPER.md`
- Architecture/monorepo: `docs/claude/ARCHITECTURE.md`, `docs/claude/MONOREPO.md`
- Craft principles & code style: `docs/claude/GREAT_PROGRAMMER.md`, `docs/claude/STYLE.md`

## 9. Atlas, Tickets, and Workspace

- **Atlas:** this repo is mapped by **atlas** (`.atlas/` + `@atlas` annotations + `MAP.md`). Navigate by concept (`MAP.md`, `bunx atlas graph --json`, `bunx atlas query`) before grepping, and keep `@atlas` blocks accurate when adding or moving files (`docs/claude/ATLAS.md`).
- **Tickets:** `tickets/README.md`.
- **Deep analysis/reports:** put in gitignored `tmp/AI_WORKSPACE/` (`docs/claude/SCRIPTS.md`) to keep chat concise.

## 10. Change Checklist

1. Confirm pattern in nearby modules and trace existing primitives.
2. Implement the smallest coherent change using existing utilities/types; remove stale/duplicate logic.
3. Keep imports aligned with alias rules and `@atlas` blocks accurate.
4. Run targeted checks, then `bun run check`.
5. Before pushing, run the cleanup scan (`.claude/skills/inixiative-cleanup-scan/SKILL.md`); `cleanupScanGate` refuses `git push` until HEAD is scanned (pure `*.md` / dotfile / tsconfig / biome diffs are exempt).
6. Summarize what changed, what was verified, and any unverified gaps.
