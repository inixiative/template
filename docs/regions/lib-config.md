<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# @inixiative/config: Warden knowledge (template)

**Routing:** Is this about @inixiative/config (v0.5.258): inixiative-config bounded (single machine check lock ~/.foundry/check.lock, 40m time limit, 12GB memory ceiling used by bun run check and bun run check:fe), shared Biome/tsconfig toolchain presets, version coherence / BOM drift check & sync, release train, retired terms guard, local dev port registry, or brand theme CSS? Jobs: running bounded checks, syncing blessed @inixiative/* versions, configuring Biome/tsconfig presets, or checking port registry blocks.

## Glossary

**inixiative-config bounded**
Bounded command runner used by `template`'s `bun run check` (`inixiative-config bounded -- bun run check:all`) and `bun run check:fe` (`inixiative-config bounded -- bun run check:fe:all`): acquires the single machine check lock (`~/.foundry/check.lock`) and enforces time and memory ceilings.

**BOM / version coherence**
Blessed set of `@inixiative/*` versions synced across workspace `package.json` files via `inixiative-config`.

**Toolchain presets**
Shared Biome and TypeScript configs exported by `@inixiative/config` and extended by `template`.

**Port registry**
Deterministic local port allocation blocks per repository/service managed by `@inixiative/config`.

**Retired terms**
Central banned-vocabulary list checked to prevent dead product names from re-entering code or docs.

## 1. What this Warden covers

`@inixiative/config@0.5.258` as installed in `template`: `inixiative-config bounded`, toolchain presets (Biome/tsconfig), BOM version coherence, release train, retired terms, port registry, and brand theme CSS.

### When NOT to speak
- Template's internal `scripts/check/runCheckAll.ts`, sharded API tests, or `cleanup-scan:record` -> `dx-tools`.
- Template's CI rule scripts under `scripts/ci/rules/` -> `conventions` / `dx-tools`.

## 2. The domain

`template` runs full checks strictly through `bun run check` (which invokes `inixiative-config bounded -- bun run check:all`), never wrapping in `lockf` and never running `check:all` directly as the full check.

| Member | Use when | Not when |
|---|---|---|
| **`bun run check` (`inixiative-config bounded`)** | Running the full repo verification serialized on `~/.foundry/check.lock` with time/memory caps | Running a single fast unit test file locally |
| **`bun run check:fe`** | Frontend-only verification through `bounded` | Changes touch API/DB/shared packages |

## 3. Everything that exists here, by class

### Class `lib-config`
- **inixiative-config bounded** `package.json#scripts.check` [primitive] Serialized bounded check runner on `~/.foundry/check.lock` | Say: "run bounded check", "check lock" | Use: `bun run check` / `bun run check:fe` | Reach: `@inixiative/config`

## 4. The specifics, in full

### Shared toolchain presets

**Routing:** Is this about setting up, extending, or changing shared TypeScript, Biome, Lefthook, or tsup presets in @inixiative/config: tsconfig/{base,node,react}.json, biome/{base,react}.json, lefthook/base.yml, node()/react() from @inixiative/config/tsup (src/tsup.ts), TS 6.0 types: ["bun"] or ignoreDeprecations: "6.0" dts fixes, or tsup CJS+ESM bundling and React externals? Jobs: configure tsconfig.json or biome.json or lefthook.yml for a repo, write tsup.config.ts, pick base vs node vs react preset, fix a TS 6.0 @types or baseUrl dts build error, adjust shared Biome lint/format rules or pre-commit hooks.

## Glossary

- **Preset:** One of three environment profiles (`base`, `node`, `react`) selecting which `tsconfig` and `biome` shared config files a repository extends.
- **Stub:** A minimal repo-root `tsconfig.json`, `biome.json`, or `lefthook.yml` whose primary job is extending the shared preset in `@inixiative/config`.
- **`tsconfig/base.json`:** The default TypeScript 6.0 compiler preset (ESNext, `bundler` resolution, `strict`, `noEmit`, `verbatimModuleSyntax`, `types: ["bun"]`).
- **`tsconfig/node.json`:** Extends `base.json` and replaces `types` with `["node"]` for Node-typed packages; chosen only via `--preset=node`.
- **`tsconfig/react.json`:** Extends `base.json` and adds `DOM` / `DOM.Iterable` libs plus `jsx: "react-jsx"`; inferred automatically when `react` is declared in any dependency field.
- **`biome/base.json`:** Shared Biome 2.5 formatter (2 spaces, 100-char width, single quotes, trailing commas, semicolons), import organizer, and linter rules.
- **`biome/react.json`:** Additive Biome ruleset enabling `correctness.useExhaustiveDependencies: "warn"` for React repositories.
- **`lefthook/base.yml`:** Shared parallel pre-commit hook config running `bun run typecheck` and `biome check` on staged `*.{ts,tsx}` files.
- **`@inixiative/config/tsup`:** The sole runtime JS/TS export of `@inixiative/config`, implemented in `src/tsup.ts`, exposing `node()` and `react()` tsup config factories.
- **TS 6.0 `ignoreDeprecations: "6.0"` shim:** Scoped inside `dts.compilerOptions` in `src/tsup.ts` so tsup's injected `baseUrl` does not fail `.d.ts` emission under TypeScript 6.0.
- **`LEFTHOOK_PREPARE`:** The worktree-safe `scripts.prepare` shell guard (owned by `src/lib.ts`) that installs git hooks using the main checkout's `lefthook` binary.
- **Optional peers:** `@biomejs/biome`, `tsup`, and `typescript` are declared as optional `peerDependencies` in `@inixiative/config` so theme-only runtime consumers stay lightweight.

## 1. What this Warden covers

This Warden owns the shared build, compiler, linter, formatter, and pre-commit hook preset files shipped by `@inixiative/config` (`tsconfig/`, `biome/`, `lefthook/base.yml`, and `src/tsup.ts`) plus the TypeScript 6.0 compatibility quirks those presets encapsulate.

### When NOT to speak

- Do **not** speak about `versions.json` toolchain pin versions, `inspect()`, `check`, `sync`, `scan`, `lib-ci.yml`, or `LEFTHOOK_PREPARE` drift findings — that is `version-coherence`.
- Do **not** speak about `inixiative-config bounded`, `scripts.check` / `scripts.check:all`, or check lock slots — that is `bounded-checks`.
- Do **not** speak about publishing packages, `train`, `candidates`, `holds`, or `RELEASE-CONDUCTOR.md` — that is `release-train`.
- Do **not** speak about CSS tokens, fonts, `data-domain`, or `theme/*.css` — that is `brand-theme`.
- Do **not** speak about `ports.json` or `src/ports.ts` — that is `port-registry`.
- Do **not** speak about retired product names or `inixiative-config terms` — that is `retired-terms`.

## 2. The domain

Every inixiative repository delegates its compiler, formatting, lint, hook, and bundle defaults to thin stubs referencing `@inixiative/config`. Because `@inixiative/config` is also imported at runtime for its CSS theme, its `tsup` entry (`src/tsup.ts`) externalizes `tsup` at build time (`tsup.config.ts`), and `@biomejs/biome`, `tsup`, and `typescript` are optional peers.

### Preset selection comparison

| Member | Use when | Not when |
| --- | --- | --- |
| `tsconfig/base.json` + `biome/base.json` | Default Bun/TS library or CLI with no `react` dependency | Repo needs DOM/JSX (`react`) or pure Node globals (`node`) |
| `tsconfig/node.json` + `biome/base.json` | Package targets Node APIs (`types: ["node"]`) explicitly via `--preset=node` | Standard Bun repo (use `base`) or React app (use `react`) |
| `tsconfig/react.json` + `biome/base.json` + `biome/react.json` | Package declares `react` in `dependencies`, `devDependencies`, or `peerDependencies` | Non-React package (auto-detection picks `base`) |
| `tsup` `node(options)` | Dual CJS + ESM TypeScript library built from `src/index.ts` | Repo does not bundle with tsup (e.g., Next.js/Vite app or Bun-only app) — nothing needed from `@inixiative/config/tsup` |
| `tsup` `react(options)` | React component/hook library needing `react`, `react-dom`, and `react/jsx-runtime` externalized | Non-React library (use `node()`) or app bundler (nothing needed) |
| Local override fields in repo stub | Repo genuinely needs extra `compilerOptions`, `exclude`, or Biome rule overrides | Duplicating defaults already in `base.json` (leave them inherited) |

### Build & TypeScript 6.0 invariants

- **No auto-`@types` in TS 6.0:** TypeScript 6.0 stopped auto-including all `node_modules/@types/*`. `tsconfig/base.json` therefore sets `"types": ["bun"]` (and `versions.json#required` mandates `@types/bun`). `tsconfig/node.json` overrides this to `"types": ["node"]`.
- **`dts: true` normalization:** Passing `dts: true` into `node({ dts: true })` or `react({ dts: true })` would normally overwrite the base `dts: { compilerOptions: { ignoreDeprecations: '6.0' } }` object and re-break TS 6.0's `baseUrl` deprecation error. `withDts()` in `src/tsup.ts` normalizes `dts: true` back to the base `dts` object. Passing a custom `dts` object (other than `true`) replaces `base.dts`, so custom `dts` objects must preserve `compilerOptions: { ignoreDeprecations: '6.0' }` if needed.
- **No error classes are thrown by `src/tsup.ts`:** It delegates directly to `tsup`'s `defineConfig`.

## 3. Everything that exists here, by class

### Class tsup-builders

- **node** `src/tsup.ts#node` [helper] Builds a standard CJS+ESM tsup config with sourcemaps, clean output, non-splitting bundle, and TS 6.0-safe dts options | Say: "configure tsup for a TypeScript library", "add a dual CJS ESM build" | Use: `export default node({ entry: ['src/index.ts'] });` | Reach: `import { node } from '@inixiative/config/tsup'`
- **react** `src/tsup.ts#react` [helper] Builds a React library tsup config extending the base options and deduplicating `['react', 'react-dom', 'react/jsx-runtime']` into `external` | Say: "bundle a React package with tsup", "externalize react and react-dom in tsup" | Use: `export default react({ external: ['zod'] });` | Reach: `import { react } from '@inixiative/config/tsup'`

### Class tsconfig-presets

- **tsconfig/base.json** `tsconfig/base.json` [primitive] Shared TypeScript 6.0 compiler options for Bun/TS repos | Say: "extend the base tsconfig", "shared TypeScript compilerOptions" | Use: `{ "extends": "@inixiative/config/tsconfig/base.json", "exclude": ["dist"] }` | Reach: `"@inixiative/config/tsconfig/base.json"`


---

### BOM, drift check and sync

**Routing:** Is this about keeping a repo coherent with the inixiative version manifest (BOM): versions.json (@inixiative/config/versions.json: bun, toolchain pins, required, ecosystem, agentic, consumers, candidates, holds), inspect() drift checks, inixiative-config check / sync / scan, ecosystem-ahead vs ecosystem-range vs stale-lock vs member-toolchain vs toolchain-lock findings, strict CLI arg parsing (src/args.ts, UsageError, exit 2), checkout discovery (discover, missingFor), lib-ci.yml reusable GitHub workflow, or division of labor with Renovate? Jobs: look up blessed or candidate versions, fix drift or stale bun.lock, understand why check failed with ecosystem-ahead, sync toolchain pins or stubs, scan all repos under a folder, wire up lib-ci.yml.

## Glossary

- **BOM (`versions.json`):** The Bill of Materials exported at `@inixiative/config/versions.json`, naming one coherent state of Bun, toolchain pins, blessed lane packages, consumers, candidates, and holds.
- **Lane (`primitives` | `agentic`):** An ordered release cascade. `primitives` maps to `manifest.ecosystem` (excluding `@inixiative/config`); `agentic` maps to `manifest.agentic`. `check` enforces the union of both.
- **Blessed set:** The mutually verified `@inixiative/*` versions in `manifest.ecosystem` and `manifest.agentic`.
- **Active candidate:** A version in `manifest.candidates` not excluded by `manifest.holds`; `check` accepts ranges admitting either blessed or active candidate and locks between them inclusively.
- **Consumer:** A private app repo in `manifest.consumers` (keyed by GitHub `owner/repo`) that follows one or more lanes and never publishes; may declare an `upstream` repo processed before it.
- **Finding:** A structured error or warning produced by `inspect()`, optionally carrying a `kind` (`stale-lock`, `ecosystem-range`, `ecosystem-ahead`, `member-toolchain`, `toolchain-lock`) and an in-memory `fix()` closure.
- **`ecosystem-ahead`:** An unfixable error reported when a repo's range admits neither blessed nor active candidate and its highest floor (across `||` parts) is above blessed without a hold — preventing lowering a range that names code the repo already uses.
- **Stale lockfile (`stale-lock`):** A `bun.lock` entry resolving to a version that violates the declared range or falls outside `[blessed, candidate]`.
- **Peer floor (`peerFloor`):** Minimum peer range `>=<major>.<minor>.0` derived from a toolchain pin; peer ranges must admit the pin and no older major.
- **`npmAlias`:** A spec of the form `npm:<target>@<range>` (e.g. `"@inixiative/session-archive": "npm:@inixiative/archive@^0.2.1"`), verified and rewritten against the target package's blessed version.
- **`lib-ci.yml`:** Reusable GitHub Actions workflow (`inixiative/config/.github/workflows/lib-ci.yml@main`) that pins Bun, runs `bun install --frozen-lockfile`, `inixiative-config check .`, and `bun run check`.
- **`UsageError`:** Error thrown by `parseCommandLine()` in `src/args.ts` on unknown commands, unknown/repeated/misplaced flags, or invalid values; `src/cli.ts` prints usage and exits with code `2`.

## 1. What this Warden covers

This Warden owns `versions.json` (the BOM schema and helpers), `inspect()` drift detection and auto-fixing, the `check`, `sync`, and `scan` CLI subcommands, strict CLI argument parsing (`src/args.ts`), checkout discovery (`discover()`, `missingFor()`), the reusable `.github/workflows/lib-ci.yml` workflow, and the ownership boundary with Renovate.

### When NOT to speak

- Do **not** speak about running `train`, publishing to npm, adoption branches (`train/adopt-*`), `holds` lifecycle mechanics, `~/.inixiative/train.lock`, or `@inixiative/config/docs/RELEASE-CONDUCTOR.md` — that is `release-train`.
- Do **not** speak about how `bounded` runs checks, multi-slot check locks, memory/time limits, or `src/bounded.ts` — that is `bounded-checks` (this Warden only notes that `inspect()` checks `scripts.check` shape against `BOUNDED_CHECK` / `OWN_BOUNDED_CHECK`).
- Do **not** speak about the contents of `tsconfig/*.json`, `biome/*.json`, `lefthook/base.yml`, or `src/tsup.ts` — that is `toolchain-presets`.
- Do **not** speak about `RETIRED_TERMS`, `inixiative-config terms`, or `scripts/ci/retired-terms/{allow,baseline}.txt` — that is `retired-terms` (this Warden only notes that `check` appends `checkRetiredTerms(dir).findings`).
- Do **not** speak about `ports.json` or `inixiative-config ports` — that is `port-registry`.
- Do **not** speak about CSS tokens or `theme/*.css` — that is `brand-theme`.

## 2. The domain

`inspect(dir, manifest, presetOverride?)` in `src/lib.ts` is the single source of truth for repo drift. Both `check` (read-only) and `sync` (applies `finding.fix?.()`, flushes, runs `bun install` / `bun update`, re-inspects) call it, and `scan` runs it across every checkout found by `trainPlan()` / `discover()`. `check` also appends `checkRetiredTerms(dir).findings`; `scan`, `sync`, and `train` do **not** run retired-terms.

### Command comparison

| Member | Use when | Not when |
| --- | --- | --- |
| `inixiative-config check [dir]` | Read-only CI or local verification of one repo (includes retired terms); exits 1 on any error | You want auto-fixes applied (use `sync`) or want to check all repos under a folder (use `scan`) |
| `inixiative-config sync [dir]` | Repair toolchain pins, stubs, scripts, `.bun-version`, `.gitignore`, member toolchain leaks, and stale `@inixiative/*` locks in one repo | Working tree is dirty without `--force`, or you are releasing new packages (use `train`) |
| `inixiative-config scan [root]` | Audit every BOM checkout under a root directory (fetches `origin`, flags behind-origin/missing/ambiguous/off-default-branch/unmerged `origin/claude/*`) | You want to modify files (use `sync`) or check retired terms (use `check` or `terms`) |
| `lib-ci.yml` reusable workflow | Setting up CI on a standard library repo | App/private repos with custom CI (template, Kingdom, Oracle, agent-session, gloss, Tribe) — call `inixiative-config terms .` from their own CI instead |
| Renovate | Bumping third-party dependencies or bumping `@inixiative/config` itself | Bumping pinned toolchain packages (`@biomejs/biome`, `typescript`, `tsup`, `@types/bun`, `lefthook`) — Renovate must be fenced off these |

### Ecosystem finding kinds comparison

| `Finding.kind` | Meaning | Auto-fix behavior |
| --- | --- | --- |
| `ecosystem-range` | Declared `@inixiative/*` range misses blessed (and active candidate) AND either its floor is below blessed or a hold covers it | Rewrites exact pin `X.Y.Z` → `<blessed>`, range → `^<blessed>` (preserving `npm:<target>@` alias form) |
| `ecosystem-ahead` | Declared range misses blessed and active candidate, and its highest floor across `||` parts is `> blessed` with no hold | **No fix** (never lowers); release must be recorded on its lane's train |
| `stale-lock` | `bun.lock` resolves to a version violating the declared range, or outside `[blessed, candidate]` (when not `ecosystem-ahead`) | `sync` runs `bun update <names>` inside each declaring package's directory (`staleUpdates`) |
| `member-toolchain` | A workspace member declares a toolchain package in `dependencies` or `devDependencies` | Removes member entry; `sync` deletes `<member>/node_modules` before `bun install` so Bun relinks |


---

### Bounded check runner

**Routing:** Is this about running full repo checks safely with `inixiative-config bounded`, the multi-slot check lock pool (`~/.foundry/check.lock`, `check-slot-1.lock`, `INIXIATIVE_CHECK_SLOTS`, `defaultCheckSlots`, `checkSlotPaths`), memory ceilings via macOS `top` / `ps` (exit 137), wall-clock time limits (exit 124), lock wait timeouts (exit 75), `lockWrapperAbove` refusing manual `lockf`/`flock` wrappers (exit 2), nested `INIXIATIVE_BOUNDED`, CI passthrough, `holdCheckLock` for train, or `scripts.check` vs `scripts.check:all`? Jobs: run a bounded check, configure check concurrency slots, debug exit 124/137/75/2, stop a runaway test from OOMing the machine, wire `scripts.check` and `scripts.check:all`.

## Glossary

- **`bounded`:** The `inixiative-config bounded -- <command...>` CLI command and `src/bounded.ts` engine that executes a full check inside a lock slot, wall-clock timeout, memory ceiling, and supervised process group.
- **Check slot pool:** A set of 1–8 `flock(2)` lock files (`~/.foundry/check.lock` for slot 0, `~/.foundry/check-slot-<i>.lock` for slots `1..N-1`) limiting how many full checks run concurrently on one machine.
- **`INIXIATIVE_CHECK_SLOTS`:** Environment variable overriding the default slot count (integer `1..8`). Defaults to `3` on `>=8` cores & `>=32 GB` RAM, `2` on `>=4` cores & `>=16 GB` RAM, and `1` otherwise.
- **`INIXIATIVE_BOUNDED` (`INSIDE_BOUNDED`):** Environment variable set to the outer `bounded` (or `holdCheckLock`) PID so nested `bounded` invocations skip acquiring a second slot while keeping their own time and memory limits.
- **`scripts.check` vs `scripts.check:all`:** Every repo puts its actual check chain in `scripts.check:all` and sets `scripts.check` to `inixiative-config bounded -- bun run check:all` (or `bun src/cli.ts bounded -- bun run check:all` inside `config`).
- **`lockWrapperAbove`:** Ancestor-process check (walking up to 40 `ppid` hops via `ps`) that rejects `bounded` with exit 2 when a caller manually wrapped it in `lockf` or `flock` on `~/.foundry/check.lock`.
- **`WITH_WATCHER`:** Shell wrapper reading file descriptor 3 (held open only by `bounded`); if `bounded` is SIGKILLed, EOF on fd 3 triggers `kill -KILL 0` to wipe the entire process group immediately.
- **`HOLDING_THE_LOCK`:** Shell wrapper that writes `held` to fd 4 once the `flock`/`lockf` is acquired so the wall-clock timer starts only after lock acquisition, and preserves `128 + signal` exit codes that macOS `lockf` otherwise collapses to `70`.
- **Memory footprint (`top` MEM):** On macOS, `fetchGroupMemory` reads `top -l 1 -n 5000 -stats pid,pgrp,mem,command` so compressed memory pages are counted (a 23 GB runaway loop can compress down to 4–9 GB RSS); Linux and `top` fallback use `ps` RSS.
- **`holdCheckLock`:** Holds one check slot for the lifetime of a parent process (used by `train`) and sets `INIXIATIVE_BOUNDED`, so the train waits once instead of re-queuing per repo.
- **`boundedVerdict`:** Formats the single-line failure summary naming the tripped bound, peak GB, and heaviest `command (pid)`.

## 1. What this Warden covers

This Warden owns `src/bounded.ts`, the `inixiative-config bounded` CLI subcommand, the multi-slot check lock pool, memory and wall-clock enforcement, process-group teardown, nested and CI behavior, `holdCheckLock`, and the `scripts.check` / `scripts.check:all` contract.

### When NOT to speak

- Do **not** speak about general `inspect()` drift rules, `versions.json`, `sync`, or `scan` — that is `version-coherence`.
- Do **not** speak about the release train's own `~/.inixiative/train.lock`, publishing, adoption branches, or `RELEASE-CONDUCTOR.md` — that is `release-train` (this Warden only covers how `train` holds a check slot via `holdCheckLock` and invokes `bounded`).
- Do **not** speak about `tsconfig`, `biome`, `lefthook`, or `tsup` presets — that is `toolchain-presets`.
- Do **not** speak about `ports.json`, `retiredTerms.ts`, or `theme/*.css` — those are `port-registry`, `retired-terms`, and `brand-theme`.

## 2. The domain

`bounded` exists because runaway tests (e.g., a Foundry test looping to 23 GB compressed memory while tool timeouts only backgrounded it) and 4–5 simultaneous full checks can thrash a shared developer machine. Instead of a global single lock that bottlenecks multi-core machines, HEAD `src/bounded.ts` implements a **multi-slot flock pool** sized to host CPU/RAM (overridable via `INIXIATIVE_CHECK_SLOTS`) while keeping slot 0 at `~/.foundry/check.lock` for compatibility with older single-slot callers.

### Execution mode comparison

| Mode / Caller | Use when | Not when |
| --- | --- | --- |
| `bun run check` (`inixiative-config bounded -- bun run check:all`) | Running any repo's full check on a shared developer machine | Running a single focused test file or inspecting one failure quickly |
| `bun run check:all` | CI runners (where `bounded` also passes straight through on `CI`), or running one targeted failure locally | Running a full check concurrently with other agent sessions on a shared host |
| `inixiative-config bounded --minutes=N --memory-gb=G -- <cmd>` | Custom limits for an unusually large or short check (allowed inside `scripts.check` before `--`) | Manually wrapping with `lockf ~/.foundry/check.lock ...` (refused with exit 2!) |
| Nested `bounded` (`INIXIATIVE_BOUNDED` set) | A check or `train` spawns an inner `bun run check` | Outer process does not actually hold a check slot (do not spoof `INIXIATIVE_BOUNDED`) |
| `CI=true` environment | GitHub Actions or isolated CI runner | Local shared machine (CI bypasses locking, memory polling, and timeout completely) |
| `holdCheckLock()` | Long multi-repo runner (`train`) needing one slot for its entire run | Single-command execution (use `runBounded`) |

### Exit codes & outcomes (`BoundedOutcome`)

| Exit code | `BoundedOutcome.ended` | Cause |
| --- | --- | --- |
| Command's code / `128+sig` | `'exited'` | Command exited normally or via signal inside bounds |
| `2` | *(CLI pre-check / `UsageError`)* | Missing `--`, invalid non-positive flag, or started under an ancestor `lockf`/`flock` on `~/.foundry/check.lock` |
| `75` (`LOCK_WAIT_EXIT_CODE`) | `'lock wait'` | Every slot stayed busy for the full `waitSeconds` (default 240 min) |
| `124` (`TIME_LIMIT_EXIT_CODE`) | `'time limit'` | Exceeded `seconds` (default 40 min, counted after lock acquisition); group SIGTERMed then SIGKILLed after 10 s |
| `127` | `'not started'` or `'exited'` | Command binary did not exist or `spawn` errored |
| `137` | `'memory ceiling'` | Process group total exceeded `memoryBytes` (default 12 GB); group stopped |
| `129 / 130 / 143` | *(signal handler)* | `bounded` itself received `SIGHUP` / `SIGINT` / `SIGTERM`; stops group before exiting |

## 3. Everything that exists here, by class

### Class cli-command

- **bounded** `src/cli.ts` [primitive] CLI entrypoint for bounded check execution; passes through directly when `process.env.CI` is set, rejects ancestor `lockf`/`flock` wrappers with exit 2, runs `runBounded`, prints `boundedVerdict`, exits with `outcome.code` | Say: "run a command under bounded limits", "queue a full check" | Use: `inixiative-config bounded [--minutes=40] [--memory-gb=12] [--wait-minutes=240] -- bun run check:all` | Reach: `inixiative-config bounded`

### Class types-and-constants



---

### Release train, holds and conductor

**Routing:** Is this about releasing inixiative packages: `inixiative-config train` (per-lane dependency order, bump, re-lock, check, commit, npm publish / bun pm pack, record candidates), `train/adopt-<pkg>-<version>` adoption branches, `train:adopt` and `worktree:create` scripts, `Train-Adopt: incomplete|complete` trailers, `<branch>-output` side branches, promoting candidates to blessed, consumers trained after lanes, config shipped last, `--push` / `--dry-run` / `--adopt-check-timeout`, `~/.inixiative/train.lock`, BOM `holds`, or the Release Conductor charter (`@inixiative/config/docs/RELEASE-CONDUCTOR.md`, `RELEASE-QUEUE.md`, why lane sessions never run `train` or merge config PRs)? Jobs: publish a new version, queue a release, move dependents onto a candidate, finish an incomplete adoption, hold a breaking major, rehearse a train.

## Glossary

- **Release train (`train`):** Dependency-ordered release cascade (`bun src/cli.ts train <root>`) that bumps `@inixiative/*` ranges, re-locks, runs checks, commits, publishes packages ahead of npm, records candidates, updates consumers, promotes ready candidates, and ships `@inixiative/config` last.
- **Release conductor:** The single Foundry-scheduled agent on the `config` repo (`@inixiative/config/docs/RELEASE-CONDUCTOR.md`) that runs every train, merges green queued `config` PRs, finishes mechanical adoptions, and maintains `~/code/inixiative/RELEASE-QUEUE.md`.
- **Two-phase blessing (Candidate → Adopt → Promote):** Published versions first enter `manifest.candidates` so CI accepts them immediately, then promote into `ecosystem`/`agentic` once every dependent passes against them.
- **Hold (`manifest.holds`):** A BOM rule `{ below, reason, until?, owner? }` keeping every version `>= below` out of the blessed set and candidates (still publishes to npm, never recorded/applied/blessed, and lowers consumer ranges at or above `below` back to blessed).
- **Adoption branch (`train/adopt-<pkg>-<version>`):** A worktree-built branch opened automatically when a repo's check fails against candidates it moved onto; never opens a PR.
- **`train:adopt` script:** Optional repo script run inside the adoption worktree after re-locking (e.g., Foundry re-recording live VCR cassettes).
- **Incomplete adoption:** An adoption branch where `train:adopt` or the post-adopt check (within `--adopt-check-timeout`, default 1800 s) failed; commits only the re-lock with trailer `Train-Adopt: incomplete (<reason>)` and saves script output on `<branch>-output`.
- **`Train-Adopt` trailer:** Git commit trailer tracking adoption state: `Train-Adopt: incomplete (<reason>)` written by the train, cleared by a hand commit carrying `Train-Adopt: complete`.
- **Train lock (`~/.inixiative/train.lock`):** Atomic hard-linked machine-wide JSON lock ensuring only one train runs at a time, with PID-reuse detection (`ps -o lstart=`) and serialized stale-lock takeover (`.takeover` mutex).
- **`adoptionTarget`:** A synthetic manifest overlaying `activeCandidates` onto `ecosystem` and `agentic` while keeping `candidates` intact so findings label candidates properly.
- **Followers:** Every checkout and adoption branch re-locked during a run; after `@inixiative/config` publishes last, every follower is re-locked onto the new config version.
- **`isConfigCheckout`:** Guard refusing to run `train` from a `bunx` or npm cache copy — `train` must run from a real git checkout of `inixiative/config` that is not behind `origin`.

## 1. What this Warden covers

This Warden owns the `inixiative-config train` release cascade, two-phase candidate/adoption/promotion blessing, BOM `holds`, dependency ordering (`topoOrder`, `consumersFor`, `trainPlan`), atomic train locking (`~/.inixiative/train.lock`), and the Release Conductor workflow (`@inixiative/config/docs/RELEASE-CONDUCTOR.md` + `~/code/inixiative/RELEASE-QUEUE.md`).

### When NOT to speak

- Do **not** speak about general `inspect()` drift checks, `sync`, `scan`, `lib-ci.yml`, or `ecosystem-ahead` details — that is `version-coherence`.
- Do **not** speak about how `bounded` enforces time/memory ceilings or multi-slot check locks — that is `bounded-checks`.
- Do **not** speak about `tsconfig`, `biome`, `lefthook`, or `tsup` presets — that is `toolchain-presets`.
- Do **not** speak about `ports.json`, `retiredTerms.ts`, or `theme/*.css` — those are `port-registry`, `retired-terms`, and `brand-theme`.

## 2. The domain

`train` runs **only** from a git checkout of `inixiative/config` (`bun src/cli.ts train ~/code/inixiative ...`), never via `bunx`. Every side effect (git merges, range edits, installs, checks, commits, publishes, BOM writes, pushes) passes through a single `effect(description, planned, run)` helper in `src/cli.ts` so `--dry-run` prints the exact plan without writing anything or taking any lock.

### Release action & role comparison

| Member / Action | Use when | Not when |
| --- | --- | --- |
| Lane session ("merged, row written") | You merged a package version bump (or opened a `config` PR for a new package/lane/hold) and added a row to `RELEASE-QUEUE.md` | Never run `train` or merge `config` PRs from a lane session (conflicts with conductor's push to `config` `main`) |
| Release conductor (`@inixiative/config/docs/RELEASE-CONDUCTOR.md`) | Running `--lane=agentic --dry-run` → `--push`, merging green queued `config` PRs, finishing mechanical adoptions, previewing `--lane=primitives --dry-run` for Aron | Making behavioral/schema/test-expectation changes (hand back to the owner session instead) |
| `train --dry-run` | Rehearsing a release, generating the primitives plan for Aron, or checking whether work is waiting | Actually publishing or mutating repos (takes no lock, never fails a check, previews adoption logic) |
| `train --lane=agentic --push` | Executing and pushing the autonomous agentic lane (no ask needed per `R-2026-11-20-02`) | Releasing primitives (primitives requires Aron's approval on the dry-run plan first) |
| BOM `holds` entry | A breaking release (`>= below`) must publish to npm without entering `ecosystem`/`agentic` or forcing dependents onto it | Temporary adoption failure on a normal release (let two-phase `candidates` + `train/adopt-*` handle it — no hold needed) |
| Lift a hold | Dependents are ready for the breaking line | Delete the key from `versions.json#holds`; the next train rediscovers the version on npm and adopts/promotes it |

### Internal error classes & exit behavior

- **`Abort`** (`src/cli.ts`): Thrown internally to halt one lane (or one consumer) without crashing the entire train; any packages already published stay recorded as candidates, none of that lane's candidates are blessed this run, and the other lane still proceeds.
- **`CheckFailed extends Abort`** (`src/cli.ts`): Thrown when `runRepoCheck` returns non-zero; if the repo moved onto active candidates (`moving.length > 0`), the checkout is restored to `HEAD` and handed to `adopt(checkout, moving)` on a branch instead of halting the lane.
- **Exit codes:** `0` when `failed.length === 0`; `1` on any failed lane/consumer, non-checkout `config`, behind-origin `config`, lock contention, or push failure; `75` (`LOCK_WAIT_EXIT_CODE`) if `holdCheckLock()` times out.

## 3. Everything that exists here, by class

### Class cli-command



---

### Retired product names

**Routing:** Is this about retired product names in public copy or docs: `inixiative-config terms [dir] [--write-baseline]`, the retired-terms rule run by `inixiative-config check`, `RETIRED_TERMS` / `scanRetiredTerms` / `checkRetiredTerms` / `writeRetiredTermsBaseline` in `src/retiredTerms.ts`, `public` vs `docs` scopes, or a repo's `@inixiative/config/scripts/ci/retired-terms/allow.txt` and `baseline.txt`? Jobs: CI failed on a retired name in a README/doc/package description, replace with the current term, allow a legitimate table/history reference, shrink or initialize baseline.txt, add a new retired term, wire `inixiative-config terms .` into non-lib-ci repos.

## Glossary

- **Retired term (`RetiredTerm`):** A legacy product or internal concept name banned from human-readable copy, defined in `src/retiredTerms.ts#RETIRED_TERMS` with `{ id, pattern, scope, instead }`.
- **`docs` scope:** Terms dead everywhere; checked in every tracked `.md`, `.mdx`, `.html`, `.astro` file plus every `package.json` `description` field.
- **`public` scope:** Terms retired only on visitor-facing surfaces (`README*.md`, `.html`, `.astro`, `.mdx`, and `package.json` `description`), allowing internal engineering docs to retain technical references where needed.
- **`@inixiative/config/scripts/ci/retired-terms/allow.txt`:** Repo-local allowlist for legitimate mentions (e.g., a retired-names table or historical doc). Stale copy must never be added here.
- **`@inixiative/config/scripts/ci/retired-terms/baseline.txt`:** Repo-local ratchet (`<path>\t<term>\t<count>`) for legacy hits predating the rule; reported as a single warning, fails if hits exceed count **or** drop below count so it only shrinks.
- **`inixiative-config terms`:** Standalone CLI command running `checkRetiredTerms` (or `writeRetiredTermsBaseline` with `--write-baseline`); used by non-`lib-ci.yml` repos.
- **`SKIPPED` paths:** Directories and files excluded from scanning: `node_modules/`, `.git/`, `.worktrees/`, `fixtures/`, `rule-violations/`, root `dist/`, `build/`, `coverage/`, `tmp/`, `.foundry/regions/`, `CHANGELOG*.md`, and `scripts/ci/retired-terms/`.

## 1. What this Warden covers

This Warden owns `src/retiredTerms.ts`, the `inixiative-config terms` CLI command, the retired-terms pass inside `inixiative-config check`, the `RETIRED_TERMS` table at HEAD, and the per-repo `scripts/ci/retired-terms/{allow,baseline}.txt` contract.

### When NOT to speak

- Do **not** speak about BOM drift checks, toolchain pins, `sync`, `scan`, or `lib-ci.yml` internals — that is `version-coherence` (note: `scan`, `sync`, and `train` intentionally do **not** run retired-terms).
- Do **not** speak about `bounded`, `release-train`, `toolchain-presets`, `port-registry`, or `brand-theme`.

## 2. The domain

The retired-terms rule prevents public copy and docs from drifting back to dead concepts while **never** inspecting TypeScript/JS code identifiers. In git repos it scans tracked and unignored files (`git ls-files -z --cached --others --exclude-standard`); outside git it walks the directory tree.

### Resolution options comparison

| Mechanism | Use when | Not when |
| --- | --- | --- |
| Rewrite the copy to `term.instead` | Stale docs, READMEs, site pages, or `package.json` descriptions using a retired name | Legitimate retired-terms documentation table or historical record |
| `@inixiative/config/scripts/ci/retired-terms/allow.txt` | Legitimate reference (e.g., `config`'s own `README.md` documenting the rule, an icon name, or a history doc) | Deferring stale copy cleanup (stale copy belongs in `baseline.txt` or gets fixed now) |
| `@inixiative/config/scripts/ci/retired-terms/baseline.txt` | Pre-existing legacy hits in a repo adopting the rule for the first time, or shrinking counts after fixing copy | Introducing a new hit (`--write-baseline` refuses to grow an existing baseline!) |
| `inixiative-config check .` | Standard lib repos using `lib-ci.yml` (runs BOM drift + retired terms together) | Private/app repos with their own CI (run `bunx inixiative-config terms .` directly) |
| Nothing needed | Code identifiers (`.ts`, `.tsx`, `.json` other than `package.json#description`), `CHANGELOG*.md`, `fixtures/`, `.foundry/regions/` | Human-readable docs or `package.json` descriptions |

### Deliberate omissions (do not add naive patterns for these)

`src/retiredTerms.ts` intentionally leaves out terms that would create mostly false positives:
- `medical` / `healthcare` (the doctor's-visit story is permitted in marketing copy; only `signetDemo` and `medicalQuestionStep` are blocked).
- `Connection` / `connectionId` (WebSocket/DB connections and live viewer socket IDs).
- `principal` (glossary term in `permissions`, job titles, principal–agent prose).
- `Cursor as a runtime` / `token savings` (regex cannot separate a claim from a comparison).

## 3. Everything that exists here, by class

### Class cli-command

- **terms** `src/cli.ts` [primitive] Runs retired-terms check on `[dir]` (default `.`), or creates/shrinks `@inixiative/config/scripts/ci/retired-terms/baseline.txt` with `--write-baseline`; exits 1 on errors or baseline growth refusal | Say: "check docs for retired names", "shrink retired-terms baseline" | Use: `bunx @inixiative/config terms . [--write-baseline]` | Reach: `inixiative-config terms`

### Class definitions-and-types

- **RetiredTerm** `src/retiredTerms.ts#RetiredTerm` [type] `{ id: string; pattern: RegExp; scope: 'public' | 'docs'; instead: string }` | Say: "retired term rule type" | Use: `RetiredTerm` | Reach: `import type { RetiredTerm } from './src/retiredTerms'`
- **RETIRED_TERMS** `src/retiredTerms.ts#RETIRED_TERMS` [primitive] Readonly array of the 7 active retired-term rules at HEAD | Say: "list of retired terms", "add a retired product word" | Use: `for (const term of RETIRED_TERMS)` | Reach: `import { RETIRED_TERMS } from './src/retiredTerms'`
- **RETIRED_TERMS_DIR** `src/retiredTerms.ts#RETIRED_TERMS_DIR` [primitive] Repo-relative directory `'scripts/ci/retired-terms'` holding `allow.txt` and `baseline.txt` | Say: "retired terms config folder" | Use: `join(root, RETIRED_TERMS_DIR)` | Reach: `import { RETIRED_TERMS_DIR } from './src/retiredTerms'`
- **RetiredTermHit** `src/retiredTerms.ts#RetiredTermHit` [type] `{ path: string; line: number; term: RetiredTerm; text: string }` | Say: "retired term match location" | Use: `RetiredTermHit` | Reach: `import type { RetiredTermHit } from './src/retiredTerms'`
- **RetiredTermsResult** `src/retiredTerms.ts#RetiredTermsResult` [type] `{ findings: Finding[]; hits: RetiredTermHit[] }` (`hits` are post-allowlist, pre-baseline) | Say: "retired terms check result type" | Use: `RetiredTermsResult` | Reach: `import type { RetiredTermsResult } from './src/retiredTerms'`

### Class scanner-and-ratchet

- **scanRetiredTerms** `src/retiredTerms.ts#scanRetiredTerms` [helper] Scans eligible files under `root` and returns all raw `RetiredTermHit[]` before applying `allow.txt` | Say: "scan repo docs for retired terms" | Use: `scanRetiredTerms(dir)` | Reach: `import { scanRetiredTerms } from './src/retiredTerms'`


---

### Local dev port registry

**Routing:** Is this about which local port a project or service runs on: ports.json (@inixiative/config/ports.json), block offsets (service default + 100 * project block), allocating a free block (block 4 is free; chorus is block 8; zealot is block 0), reserved macOS AirPlay ports 5000/7000, collision checking, inixiative-config ports [project], or maintaining portsFor/portConflicts/projects/services in src/ports.ts? Jobs: look up a project's local web/api/http/postgres/redis/minio/muninn port, allocate a block for a new project, add a new service default, verify zero port collisions.

## Glossary

- **Port registry (`ports.json`):** The canonical JSON map exported at `@inixiative/config/ports.json` defining `blockSize`, `reserved` ports, `services` defaults, and `projects` block numbers.
- **Block:** Non-negative integer assigned to one project. A project's port for a service equals `services[service] + projects[project] * blockSize` (`blockSize = 100`).
- **Block 0 (defaults):** Exclusively assigned to `zealot` (Aron's 2026-10-20 choice because Zealot already runs on defaults). Every other project must sit off block 0.
- **Reserved ports:** System-occupied ports (`5000` and `7000`, macOS AirPlay Receiver) that no `project × service` combination may ever collide with.
- **`portsFor(project)`:** Pure function in `src/ports.ts` computing the full `Record<Service, number>` map for a registered project.
- **`portConflicts()`:** Integrity validator in `src/ports.ts` returning collision strings across all `project × service` pairs and reserved ports; `test/ports.test.ts` asserts it returns `[]`.
- **`inixiative-config ports`:** CLI subcommand printing `<project>: web=... api=... ...` for all projects or one named project (exits 2 on unknown project name).

## 1. What this Warden covers

This Warden owns `ports.json` (`@inixiative/config/ports.json`), `src/ports.ts`, the `inixiative-config ports` CLI subcommand, and the collision-free block allocation rules enforced by `test/ports.test.ts`.

### When NOT to speak

- Do **not** speak about `versions.json`, `check`, `sync`, or `scan` — that is `version-coherence`.
- Do **not** speak about `bounded`, `release-train`, `toolchain-presets`, `retired-terms`, or `brand-theme`.

## 2. The domain

Every inixiative repo that runs local services reads or follows `ports.json` so multiple apps, databases, Redis instances, MinIO buckets, and daemons can run side-by-side on one developer machine without colliding. Adding a new project means assigning the next unused non-zero block (currently block `4` is free, or `9+`); adding a new service means adding its standard default port to `services` and running `bun test test/ports.test.ts` to verify zero collisions with existing projects or reserved ports `5000`/`7000`.

### Lookup comparison

| Member | Use when | Not when |
| --- | --- | --- |
| `bunx @inixiative/config ports [project]` | Quick human or shell lookup of one or all projects' local ports | Importing port numbers inside application code or scripts |
| `@inixiative/config/ports.json` | Reading raw registry JSON from any downstream repo | You are inside `config`'s own TS source/tests (use `src/ports.ts`) |
| `portsFor(project)` / `portConflicts()` | Computing or validating ports inside `inixiative/config` (`src/cli.ts`, `test/ports.test.ts`) | External consumers (`src/ports.ts` is not exported in `package.json#exports`; consumers import `@inixiative/config/ports.json`) |

### Error behavior

- `inixiative-config ports <unknown>`: prints `✗ unknown project: <arg> (template, kingdom, ...)` and exits `2`.

## 3. Everything that exists here, by class

### Class cli-and-asset

- **ports.json** `ports.json` [primitive] Canonical local port registry exported as `@inixiative/config/ports.json` | Say: "read the port registry", "find Kingdom or Chorus local ports" | Use: `import ports from '@inixiative/config/ports.json'` | Reach: `"@inixiative/config/ports.json"`
- **ports** `src/cli.ts` [primitive] CLI command printing resolved ports for every project or a single `[project]` | Say: "print local dev ports", "check port for archive" | Use: `bunx @inixiative/config ports chorus` | Reach: `inixiative-config ports`

### Class internal-helpers

- **Service** `src/ports.ts#Service` [type] Union of all service keys in `ports.json#services` | Say: "port service name union" | Use: `Service` | Reach: `import type { Service } from './src/ports'`
- **Project** `src/ports.ts#Project` [type] Union of all project keys in `ports.json#projects` | Say: "port project name union" | Use: `Project` | Reach: `import type { Project } from './src/ports'`
- **projects** `src/ports.ts#projects` [primitive] Array of all registered `Project` names | Say: "list registered port projects" | Use: `projects` | Reach: `import { projects } from './src/ports'`
- **services** `src/ports.ts#services` [primitive] Array of all registered `Service` names | Say: "list registered port services" | Use: `services` | Reach: `import { services } from './src/ports'`
- **portsFor** `src/ports.ts#portsFor` [helper] Returns `Record<Service, number>` for `project` using `registry.services[s] + registry.projects[project] * registry.blockSize` | Say: "compute all ports for a project" | Use: `portsFor('kingdom')` | Reach: `import { portsFor } from './src/ports'`
- **portConflicts** `src/ports.ts#portConflicts` [helper] Checks every `project × service` port against `reserved` (and against raw service defaults if no project owns block 0) and returns collision descriptions | Say: "check port registry for collisions" | Use: `expect(portConflicts()).toEqual([])` | Reach: `import { portConflicts } from './src/ports'`

## 4. The specifics, in full

### Complete `ports.json` registry at HEAD

- **`blockSize`:** `100`
- **`reserved`:** `5000` (macOS AirPlay Receiver), `7000` (macOS AirPlay Receiver)
- **`services` (base defaults):**
  - `web`: `3000`, `admin`: `3001`, `superadmin`: `3002`
  - `http`: `4000`
  - `postgres`: `5432`, `redis`: `6379`
  - `api`: `8000`, `muninn`: `8475`, `muninnUi`: `8476`
  - `minio`: `9000`, `minioConsole`: `9001`

### Project block table & key resolved ports

| Project | Block | `web` / `admin` / `superadmin` | `http` | `postgres` | `redis` | `api` | `muninn` / `muninnUi` | `minio` / `minioConsole` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `zealot` | 0 | 3000 / 3001 / 3002 | 4000 | 5432 | 6379 | 8000 | 8475 / 8476 | 9000 / 9001 |
| `template` | 1 | 3100 / 3101 / 3102 | 4100 | 5532 | 6479 | 8100 | 8575 / 8576 | 9100 / 9101 |
| `kingdom` | 2 | 3200 / 3201 / 3202 | 4200 | 5632 | 6579 | 8200 | 8675 / 8676 | 9200 / 9201 |
| `monorepo` | 3 | 3300 / 3301 / 3302 | 4300 | 5732 | 6679 | 8300 | 8775 / 8776 | 9300 / 9301 |
| *(free)* | **4** | — | — | — | — | — | — | — |
| `foundry` | 5 | 3500 / 3501 / 3502 | 4500 | 5932 | 6879 | 8500 | 8975 / 8976 | 9500 / 9501 |
| `oracle` | 6 | 3600 / 3601 / 3602 | 4600 | 6032 | 6979 | 8600 | 9075 / 9076 | 9600 / 9601 |
| `archive` | 7 | 3700 / 3701 / 3702 | 4700 | 6132 | 7079 | 8700 | 9175 / 9176 | 9700 / 9701 |
| `chorus` | 8 | 3800 / 3801 / 3802 | 4800 | 6232 | 7179 | 8800 | 9275 / 9276 | 9800 / 9801 |

### Test invariants (`test/ports.test.ts`)

1. `portConflicts()` must be empty (`[]`).
2. Every project must have a unique block number.
3. Only the block-0 project (`zealot`) may sit on any service's raw default port.


---

### Brand theme CSS

**Routing:** Is this about styling an app or marketing page with the inixiative brand: importing @inixiative/config/theme/{public,status,domains,marketing}.css or theme/fonts/*, HSL channel tokens (`hsl(var(--app-primary))`), `--app-*` slots, `--success`/`--warning`/`--error` or `--status-*` work status tokens and `--badge-*`, nested `data-domain` palettes (`agentic`, `building-blocks`, `governance`, `inixiative`), `.marketing` classes in `@layer components` (`eyebrow`, `status-dot`, `button`, `card`, `section`, `prose`, `nav`, `footer`), dark mode via `.dark`, stylesheet load order, WCAG AA 4.5:1 accent contrast, reduced motion, or why `@inixiative/config` keeps zero runtime dependencies? Jobs: style a web app or landing page, switch domain palette, color agent work status, fix CSS cascade/specificity, add a token without shadowing Tailwind.

## Glossary

- **HSL channel tokens:** Every colour CSS variable holds bare `H S% L%` channels (never `hsl(...)`), consumed via `hsl(var(--app-primary))` or with alpha `hsl(var(--border) / .5)`.
- **`theme/public.css`:** Base brand sheet defining `@font-face` rules (Instrument Sans, Bricolage Grotesque, JetBrains Mono), Base, `--app-*`, Status (`--success`/`--warning`/`--error`), UI (`--card`, `--muted`, `--border`, `--shadow`, `--radius`), and Type tokens for `:root` (light) and `.dark`.
- **`theme/status.css`:** Agent/thread work status layer (`--status-problem`, `attention`, `working`, `queued`, `done`, `idle`, `archived`) plus `--badge-ink` / `--badge-knockout`.
- **`theme/domains.css`:** Four nested palettes switched via `data-domain="agentic | building-blocks | governance | inixiative"` mapping raw per-mode palette vars into the four `--app-*` slots plus `--ring`.
- **`theme/marketing.css`:** Fluid type/spacing/radius/motion/elevation tokens and shared `.marketing` page components scoped inside `@layer components` behind `:where(.marketing)`, containing zero literal colour values.
- **`--app-*` slots:** Four semantic palette slots (`primary`, `secondary`, `tertiary`, `quaternary`, each with `-foreground`) read directly so nested `data-domain` works even where template's `--primary` resolves only on `:root`.
- **Light / Dark modes:** Light is `:root`; dark is the `.dark` class on `<html>`. Long-form reading (`.prose`) is designed for the light theme (no `.dark`).
- **`demo/marketing.html`:** Unshipped visual specimen in this repo showing every domain palette, type scale, buttons, cards, sections, and `.prose`.

## 1. What this Warden covers

This Warden owns all four exported CSS stylesheets under `theme/`, the self-hosted variable fonts under `theme/fonts/`, load-order and cascade rules, domain palette nesting, marketing component classes, contrast/reduced-motion/Tailwind-collision test invariants (`test/theme.test.ts`), and the zero-runtime-dependency packaging rule.

### When NOT to speak

- Do **not** speak about `tsconfig`, `biome`, `lefthook`, or `tsup` presets — that is `toolchain-presets`.
- Do **not** speak about `versions.json`, `check`, `sync`, or `scan` — that is `version-coherence`.
- Do **not** speak about `bounded`, `release-train`, `retired-terms`, or `port-registry`.

## 2. The domain

Theme stylesheets are layered so apps only pull what they need, and every variable referenced by any sheet is guaranteed to be defined by the theme (`test/theme.test.ts`). Because apps import `@inixiative/config/theme/*.css` at runtime, `@inixiative/config` is a runtime `dependency` of apps and must have **zero** `dependencies` and only **optional** `peerDependencies`.

### Stylesheet & load-order comparison

| Stylesheet | Use when | Not when / Load-order constraint |
| --- | --- | --- |
| `@inixiative/config/theme/public.css` | Every branded app or marketing page (always first) | Do not serve without its sibling `./fonts/` directory (relative `url("./fonts/...")`) |
| `@inixiative/config/theme/status.css` | Apps showing agent/thread work state (Foundry, Kingdom) | Marketing pages with no work-status UI (nothing needed); always load **after** `public.css` |
| `@inixiative/config/theme/domains.css` | Multi-domain hubs or non-agentic product sites (`building-blocks`, `governance`, `inixiative`) | Single-domain agentic app (already matches `public.css` defaults); load **after** `public.css` and after template's `theme.css` (because `[data-domain]` ties `:root`/`.dark` specificity!) |
| `@inixiative/config/theme/marketing.css` | Marketing/landing/whitepaper pages with `class="marketing" data-domain="..."` | Authenticated app dashboards (nothing needed); load **after** `public.css` and `domains.css` |

### Domain palette comparison

| `data-domain` | Products / Use when | Slots (Primary / Tertiary / Quaternary) |
| --- | --- | --- |
| `agentic` | Kingdom, Foundry, Archive, Oracle (identical to `public.css`) | Lime (yours/live) / Blue (shared) / Pink (Signet) |
| `building-blocks` | Primitives (json-rules, permissions, transitions, field-map, ...) | Amber / Teal / Brick |
| `governance` | Whitepaper and governance proposals | Violet / Jade / Rose |
| `inixiative` | Org hub linking out to all three domains | Neutral ink primary; `secondary` = agentic primary, `tertiary` = building-blocks primary, `quaternary` = governance primary |

## 3. Everything that exists here, by class

### Class theme-stylesheets

- **theme/public.css** `theme/public.css` [primitive] Core brand tokens (`:root` + `.dark`) and `@font-face` declarations for Instrument Sans, Bricolage Grotesque, and JetBrains Mono | Say: "import inixiative base theme", "brand font and color tokens" | Use: `import '@inixiative/config/theme/public.css';` | Reach: `"@inixiative/config/theme/public.css"`
