<!-- Maintained by Oracle (docs/regions/). Do not hand-edit; changes are synced automatically. -->

# Atlas architecture map (@inixiative/atlas): Warden knowledge (template)

**Routing:** Is this about @inixiative/atlas (v0.5.1) or .atlas/ architecture annotations: @atlas docblock headers (@kind, @partOf, @uses, @layer), .atlas/kinds.ts and .atlas/config, atlas check / coverage / map / graph / query / reports CLI, CI annotation gates, or agent thesaurus/hooks? Jobs: adding or fixing @atlas headers on new files, checking architecture coverage, or querying the codebase dependency graph.

## Glossary

**@atlas block**
Top-of-file JSDoc annotation declaring `@kind`, `@partOf`, and `@uses` so `@inixiative/atlas` validates architecture boundaries and builds the dependency graph.

**.atlas/kinds.ts**
Template's local kind definitions registered with `@inixiative/atlas@0.5.1`.

**atlas check / coverage**
CLI gates verifying every source file carries valid `@atlas` metadata and respects declared layer/dependency rules.

## 1. What this Warden covers

`@inixiative/atlas@0.5.1` setup, `@atlas` annotation syntax, validation/CI coverage gates, map/graph/query outputs, and agent integration as used in `template`.

### When NOT to speak
- Monorepo package boundaries and import aliases (`@template/*`, `#/`) -> `monorepo-architecture`.
- General CI rules under `scripts/ci/rules/` -> `dx-tools` / `conventions`.

## 2. The domain

Every source file in `template` declares its architectural role via an `@atlas` docblock verified in CI.

## 3. Everything that exists here, by class

### Class `lib-atlas`
- **@atlas** `.atlas/` [primitive] File-level architectural annotation (`@kind`, `@partOf`, `@uses`) checked by `@inixiative/atlas@0.5.1` | Say: "add atlas header to a new file", "fix atlas check error" | Use: `/** @atlas @kind service @partOf ... @uses ... */` | Reach: `@inixiative/atlas`

## 4. The specifics, in full

### Install, CLI and .atlas config

**Routing:** Is this about installing or running atlas in a repo, the CLI binary and shared flags (--root, --json, --version, --help), `atlas init`, configuring `.atlas/` (`config.ts`, `kinds.ts`, `concepts.ts`), `defineConfig`, `partOfFor`, `isPartOfFor`, `DEFAULT_KINDS`, `ConceptRegistry`, `conceptClass`, `conceptClasses`, `invert`, `references` resolvers, `loadConfig` / `bindAtlasImports`, or which files atlas considers (`include`, `ignore`, `ALWAYS_IGNORE`, `git ls-files`, path-tagged files, text encodings, `analyze`, `walkFiles`, `matchGlob`)? Jobs: install atlas, bootstrap `.atlas/`, define concepts or kinds, write reference resolvers, include or ignore files, understand how atlas loads config or walks a repo.

## Glossary

- **`.atlas/` folder** — Repo-root directory holding up to four TypeScript config files: `config.ts`, `kinds.ts`, `concepts.ts`, and optional `thesaurus.ts`.
- **`@inixiative/atlas/config`** — Dedicated package subpath export (`src/config/defineConfig.ts`) used by `.atlas/config.ts` for `defineConfig`, `partOfFor`, and config types.
- **self-bound imports (`bindAtlasImports`)** — Bun runtime plugin (`atlas-config-self`) that rewrites `@inixiative/atlas` and `@inixiative/atlas/config` imports inside `.atlas/**/*.ts` to the running atlas instance so non-JS repos need no `node_modules`.
- **`ConceptRegistry`** — Repo-owned record in `.atlas/concepts.ts` mapping concept keys (`class:name` or bare tag) to bags of named string arrays (`ConceptEntry`).
- **concept class** — The prefix before `:` in a concept key (e.g. `feature`, `primitive`, `infrastructure`); consumer-defined, never hardcoded by atlas.
- **constituent category** — Consumer-defined field in `ConceptEntry` (e.g. `module`, `package`, `integration`) inverted by `partOfFor(category, '$1')` to derive `@partOf`.
- **reference category** — Consumer-defined field in `ConceptEntry` (typically `docs`) mapped to repo-relative file paths by `references` resolvers and inverted into `docToConcepts`.
- **`partOfFor` descriptor** — Lazy token `{ __atlasPartOfFor: true, category, capture }` decoupling `.atlas/config.ts` from `.atlas/concepts.ts` evaluation order.
- **`DEFAULT_KINDS`** — Built-in readonly tuple of 30 file role names (26 backend/shared + 4 frontend) that repos extend in `.atlas/kinds.ts`.
- **capture glob (`$1`, `$2`)** — Atlas glob syntax extending `*`, `**`, `**/`, `?`, and `{a,b}` with numbered single-segment captures (`([^/]+)`).
- **`ALWAYS_IGNORE`** — Hardcoded globs never walked regardless of config: `node_modules`, `.git`, `dist`, `.atlas`, root `MAP.md`, `COVERAGE.md`, `atlas.html`, `pnpm-lock.yaml`.
- **path-tagged file** — Considered file with no comment style (`.json`, `.txt`, images); tagged solely from matching stamp rules (`tagging: 'path'`), never edited, no `@uses`.
- **`Analysis`** — Single-pass snapshot `{ root, config, files }` returned by `analyze(root)` and consumed by `check`, `coverage`, `graph`, `generate`, `report`, and `query`.
- **`TextEncoding`** — Detected source encoding (`utf-8`, `utf-8-bom`, `utf-16le`, `utf-16be`) preserved when reading and re-writing files; invalid-byte files have `exact: false`.

## 1. What this Warden covers

This Warden owns installing and invoking `@inixiative/atlas` (Bun runtime, untrusted-repo security note, `atlas` CLI dispatch and shared flags), bootstrapping `.atlas/` with `atlas init`, authoring `.atlas/config.ts`, `.atlas/kinds.ts`, and `.atlas/concepts.ts`, registry helpers (`conceptClass`, `conceptClasses`, `invert`), config loading and validation, capture-glob matching, and file discovery/encoding (`walkFiles`, `consideredFiles`, `readText`, `encodeText`, `analyze`).

### When NOT to speak

- **`annotation-blocks`**: Do NOT answer questions about `@atlas` block tag syntax/semantics (`@kind`/`@partOf`/`@uses`/`@constructs`, `@uses none`, `@uses?`, `@atlas pin`), comment-style tables or preamble placement (`COMMENT_STYLES`, `COMMENT_TABLE`, `styleFor`, `preambleEnd`), parsing (`parseAtlasBlock`, `locateAtlasBlock`), or stamping/patching (`atlas stamp`, `applyStamp`, `renderBlock`, `stampFor`).
- **`validation-and-ci`**: Do NOT answer questions about `atlas check` problem kinds or `--warn-only`, `atlas coverage` buckets or `--min`/`--ratchet`/`--update-baseline`, CI rollout phases, or GitHub Actions / pre-commit examples.
- **`map-outputs`**: Do NOT answer questions about `atlas graph` output shapes, `atlas query` flags or `json-rules` predicates, `atlas generate` (`MAP.md`), or `atlas report` (`COVERAGE.md`, `atlas.html`).
- **`agent-integration`**: Do NOT answer questions about `atlas hook read|grep`, `atlas setup`, `.claude/settings.json`, `cachedGraph`, `renderNeighbourhood`, `renderConceptMatches`, or `.atlas/thesaurus.ts` phrase-matching rules (except noting that `loadConfig` loads and validates `thesaurus.ts`'s shape).

## 2. The domain

A consuming repository configures atlas through up to four TypeScript files in `.atlas/`. `loadConfig(root)` registers a Bun `onLoad` plugin (`atlas-config-self`) that rewrites bare imports of `@inixiative/atlas` and `@inixiative/atlas/config` inside `.atlas/**/*.ts` to the running atlas binary's own source files, then dynamically imports all four files in parallel. Missing files are optional (defaults apply); present files that fail to export the expected name, declare malformed keys, reference unknown comment styles, or contain malformed thesaurus entries throw immediately rather than silently degrading.

`analyze(root)` runs `loadConfig(root)`, calls `consideredFiles(root, config)` (which invokes `walkFiles` using `git ls-files` or a fallback glob scan), and reads/parses up to `READ_CONCURRENCY = 64` files concurrently via `mapLimit`. Every read-only CLI command consumes the resulting `Analysis`.

### Installation modes

| Member | Use when | Not when |
|---|---|---|
| `bun add -d @inixiative/atlas` | JavaScript/TypeScript repo with `package.json`; pins version in lockfile and lets `atlas setup` use `node_modules/.bin/atlas` | Non-JS repo (Python, Go, Rust, docs) with no `package.json` |
| `bunx @inixiative/atlas <cmd>` | Any repo without `package.json` or `node_modules`; only Bun is required because `.atlas/` imports self-bind | You accidentally type `bunx atlas` (that installs an unrelated npm package!) |
| `bun run ./bin/atlas.ts` or `bun src/cli.ts` | Developing inside the `atlas` repo itself | Consuming atlas from another repository |

### `.atlas/` configuration files

| File | Required export(s) | Default when absent | Use when | Not when |
|---|---|---|---|---|
| `.atlas/config.ts` | `default` or `config` (`AtlasConfigInput`) | `include: null, stamp: [], ignore: [], references: {}, comments: COMMENT_TABLE` | Setting `include`/`ignore`, `stamp` rules, `references` resolvers, or extra `comments` styles | Defining concepts or kinds (put those in sibling files) |
| `.atlas/kinds.ts` | `KINDS` or `default` (`readonly string[]`) | `DEFAULT_KINDS` (30 roles) | Extending `DEFAULT_KINDS` with repo-specific file roles (`[...DEFAULT_KINDS, 'job']`) | Nothing needed if the 30 default roles suffice; never put architectural layers (`feature`, `primitive`, `infrastructure`) here |
| `.atlas/concepts.ts` | `CONCEPTS` or `default` (`ConceptRegistry`) | `{}` | Declaring every valid concept, its constituent folders, and its `docs` references | Storing status, maturity, notes, or external ticket IDs (those rot) |
| `.atlas/thesaurus.ts` | `THESAURUS` or `default` (`Thesaurus`) | `{}` | Mapping search phrases to concepts for `atlas hook grep` (see `agent-integration`) | Nothing needed if you do not use `atlas hook grep` |

### File inclusion modes (`include` vs `ignore` vs `ALWAYS_IGNORE`)

| Mechanism | Use when | Not when |
|---|---|---|
| `include` unset (`null`) | Default: consider every file with a known comment style PLUS every file a stamp rule tags by path | You want to restrict atlas strictly to `apps/` and `packages/` |
| `include: [...globs]` | Limiting atlas to specific trees (e.g. `['apps/**/*.ts', 'apps/*/package.json']`) | Forgetting to add path-tagged files (`.json`, `.txt`) when `include` is set—they are only included if matched by `include` |
| `ignore: [...globs]` | Exempting tests, barrels (`**/index.ts`), generated files (`**/*.gen.ts`), or type declarations (`**/*.d.ts`) | Trying to un-ignore `ALWAYS_IGNORE` entries (`.git`, `.atlas`, `node_modules`, `dist`, `MAP.md`, `COVERAGE.md`, `atlas.html`, `pnpm-lock.yaml`) |
| Nothing needed | Files already listed in `.gitignore`, submodules, nested worktrees, symlinks, binary files, UTF-32, or BOM-less UTF-16 | Running outside a git work tree (where `.gitignore` does not apply and `allFiles` scans everything) |

### Errors thrown in this region

All errors are plain `Error` instances (no custom error subclasses); `runCli` catches any thrown error and formats `atlas: <message>` with exit code `1`:
- `init`: `"<dir> already exists; atlas init only starts a new one"`; `"no files in a comment style atlas knows; write .atlas/config.ts by hand and add your file types under `comments`"`.
- `loadConfig`: `".atlas/<file> exists but exports none of: <names>"`; `".atlas/config.ts: comments.<style> is not a comment style (…)"`; `".atlas/config.ts: comments.<style> must list '.ext' extensions or file names"`; `".atlas/concepts.ts: malformed concept key '<key>' — use 'class:name' or a bare tag"`; `".atlas/thesaurus.ts: '<concept>' must be { phrases: string[]; doc?: string }"`.
- `walkFiles`: `"no such directory: <root>"`; `"atlas lists files with git, and git is not installed"`; `"git rev-parse failed in <root>: <err>"`; `"git ls-files failed in <root>: <err>"`.

## 3. Everything that exists here, by class

### Class atlas-config (public API)

- **defineConfig** `src/config/defineConfig.ts#defineConfig` [helper] Identity helper providing type checking for `.atlas/config.ts`. | Say: "define atlas config", "typed config.ts" | Use: `export default defineConfig({ include: ['src/**/*.ts'], stamp: [] })` | Reach: `import { defineConfig } from '@inixiative/atlas/config'` (also `'@inixiative/atlas'`)


---

### The @atlas annotation block

**Routing:** Is this about the top-of-file @atlas annotation block itself: @kind, @partOf, @uses, @uses none, @uses?, @constructs, @atlas pin, parsing or locating blocks (parseAtlasBlock, locateAtlasBlock, AtlasAnnotation, LocatedBlock, UsesState), comment syntax and placement across languages (COMMENT_STYLES, COMMENT_TABLE, CommentStyle, CommentStyleName, CommentTable, mergeCommentTable, entryFor, styleNameFor, styleFor, preambleEnd, `comments` config option, shebangs, front matter, Go/PHP/reST rules), or stamping/patching blocks from path rules (`atlas stamp`, --write, --overwrite, stampFor, applyStamp, renderBlock, resolveTargets, inScope, skipped files)? Jobs: tag a file, write an @atlas block, parse a file's block, add a language extension, auto-stamp files from path rules.

## Glossary

- **`@atlas` block** — Top-of-file comment opening with `@atlas` (or `@atlas pin`) that declares a file's structural axes.
- **`@kind`** — Required multi-valued axis naming the file's *role(s)* from `.atlas/kinds.ts` (e.g. `controller`, `constructor, registry`); never an architectural layer.
- **`@partOf`** — Required multi-valued axis listing concept(s) this file *composes* (removing the file breaks those concepts).
- **`@uses`** — Optional curated axis listing real, load-bearing concept dependencies this file relies on without being part of them; never auto-stamped.
- **`@constructs`** — Optional axis on `@kind constructor` files stating what category of thing the constructor builds.
- **`UsesState`** — Four-way curation state on `AtlasAnnotation`: `'absent'` (no `@uses` line = uncurated), `'none'` (`@uses none` or bare `@uses` = curated-empty), `'values'` (`@uses x` = curated), `'proposed'` (`@uses? x` = tentative proposal).
- **`@atlas pin`** — Opener flag setting `pinned: true`, exempting the block's derivable axes from `atlas stamp --overwrite`.
- **`CommentStyle`** — Discriminated union describing either a `block` comment (`open`/`close`/`writeOpen`/`writeClose`/`line`) or a `line` comment (`prefix`/`writePrefix`), plus optional `blankAfter` and `placeAfter` placement rules.
- **`COMMENT_STYLES` / `COMMENT_TABLE`** — Built-in map of 8 comment styles (`c`, `html`, `mdx`, `hash`, `slash`, `dash`, `semicolon`, `dotdot`) and the extensions/filenames assigned to each.
- **preamble (`preambleEnd`)** — Leading lines that must precede a fresh `@atlas` block (shebang, Emacs file vars, Python/Ruby encoding, Dockerfile directives, Go build constraints, Markdown front matter, XML prolog, `<?php`, CSS `@charset`).
- **`StampMode`** — Either `'additive'` (default: fill absent tags, union with existing, never remove) or `'overwrite'` (resync derivable `@kind`/`@partOf`/`@constructs` to rules while keeping curated `@uses` and skipping `@atlas pin`).
- **`StampSkip`** — Reason `stamp` leaves a file untouched: `'unreadable'` (unparseable comment mentioning `@atlas`), `'no-place'` (e.g. PHP starting as HTML), or `'encoding'` (non-exact bytes such as Windows-1252).

## 1. What this Warden covers

This Warden owns the `@atlas` annotation grammar and curation semantics (`@kind`, `@partOf`, `@uses`, `@constructs`, `@atlas pin`), block location and parsing (`parseAtlasBlock`, `locateAtlasBlock`), the multi-language comment-style table and preamble placement rules (`COMMENT_STYLES`, `COMMENT_TABLE`, `mergeCommentTable`, `entryFor`, `styleNameFor`, `styleFor`, `preambleEnd`), and the `atlas stamp` patcher (`stampFor`, `renderBlock`, `applyStamp`, `runStamp`, `resolveTargets`, `inScope`).

### When NOT to speak

- **`setup-and-config`**: Do NOT answer questions about installing atlas, `atlas init`, `.atlas/config.ts` schema (`defineConfig`, `partOfFor`, `ConceptRegistry`, `DEFAULT_KINDS`), `loadConfig`, or `git ls-files` walking / encoding detection (except how `encoding` skip affects `stamp`).
- **`validation-and-ci`**: Do NOT answer questions about `atlas check` enforcement rules, `atlas coverage` metrics/ratchets, or CI workflows.
- **`map-outputs`**: Do NOT answer questions about `atlas graph`, `atlas query`, `atlas generate` (`MAP.md`), or `atlas report` (`COVERAGE.md`, `atlas.html`).
- **`agent-integration`**: Do NOT answer questions about `atlas hook read|grep`, `atlas setup`, `cachedGraph`, or `.atlas/thesaurus.ts`.

## 2. The domain

Every language is mapped through one table (`COMMENT_TABLE`) to one of 8 `CommentStyle` definitions plus per-extension `LANGUAGE_RULES` (JS/TS write `/**`, Go gets `blankAfter: true`, PHP requires `placeAfter: /^<\?php\b/m`). The parser (`locateAtlasBlock` + `parseAtlasBlock`) reads the first comment opening with `@atlas` in the file's style. The patcher (`applyStamp` + `renderBlock`) evaluates stamp rules via `stampFor`, splices or inserts a canonical block below `preambleEnd(path, source)`, preserves CRLF/LF and BOM/UTF-16 encoding, and never overwrites curated `@uses` or `@atlas pin` blocks.

### Annotation axes & `@uses` states

| Member | Use when | Not when |
|---|---|---|
| `@kind <roles>` | Naming the file's role(s) from `.atlas/kinds.ts` (e.g. `controller`, `constructor, registry`) | Putting architectural layers (`feature`, `primitive`, `infrastructure`)—those belong in `@partOf` |
| `@partOf <concepts>` | Listing concept(s) the file composes (multi-valued is normal: `feature:billing, superadmin`) | Listing a dependency the file merely calls into (use `@uses`) |
| `@uses <concepts>` | Real, load-bearing concept dependencies someone checking blast radius must see | Incidental touches (e.g. one `db.x.update()` through request context), or concepts already in `@partOf` |
| `@uses none` | A human/agent audited the file and confirmed it has no load-bearing `@uses` dependencies (`usesState: 'none'`) | Nobody has audited `@uses` yet—omit the line instead so it stays `uncurated` |
| `@uses? <concepts>` | Recording a tentative/proposed dependency awaiting human review (`usesState: 'proposed'`) | Confirmed dependencies (drop the `?`) |
| (omit `@uses` line) | Default state (`usesState: 'absent'` = uncurated) before human/agent dependency curation | You already audited it and found zero dependencies (write `@uses none`) |
| `@constructs <output>` | On `@kind constructor` files declaring what category of thing `make*()` builds | Ordinary services/controllers that do not construct a category |
| `@atlas pin` | Hand-curated block whose `@kind`/`@partOf` intentionally override stamp rules (exempts from `--overwrite`) | Normal blocks that should stay in sync with `.atlas/config.ts` rules |

### `atlas stamp` modes

| Member | Use when | Not when |
|---|---|---|
| `atlas stamp [targets…]` (default dry-run, additive) | Previewing what rules would add without modifying files | Persisting edits (add `--write`) |
| `atlas stamp [targets…] --write` (additive) | Filling missing blocks or adding new tags from rules without removing existing tags | Removing stale rule-derived tags after renaming a rule (use `--overwrite`) |
| `atlas stamp [targets…] --overwrite --write` | Resyncing derivable `@kind`/`@partOf`/`@constructs` to current rules while preserving `@uses` and skipping `@atlas pin` | Expecting `--overwrite` to touch `@uses` or pinned blocks (it never does) |
| Nothing needed (path-tagged files) | Files with no comment style (`.json`, `.txt`, images) are tagged purely by matching stamp rules; `stamp` never edits them | Expecting a comment to be inserted into JSON |

### Errors thrown in this region

- `resolveTargets(root, raw)` throws plain `Error`: `"no such directory: <root>"`, `"no such file or folder: <target>"`, `"target is outside the repo root: <target>"`. (Note: `atlas stamp all` now fails unless a file/folder named `all` exists—omit targets to stamp the whole repo.)

## 3. Everything that exists here, by class

### Class block-parser (public API)

- **parseAtlasBlock** `src/parse/parseAtlasBlock.ts#parseAtlasBlock` [primitive] Parses the first comment opening with `@atlas` in `style` into an `AtlasAnnotation`, or `null` if absent. Scoped strictly to that block. | Say: "parse @atlas comment from source", "read file tags" | Use: `const ann = parseAtlasBlock(source, style)` | Reach: `import { parseAtlasBlock } from '@inixiative/atlas'`
- **locateAtlasBlock** `src/parse/parseAtlasBlock.ts#locateAtlasBlock` [primitive] Finds the character span `{ start, end, text }` of the first `@atlas` comment in `style`, or `null`. | Say: "find @atlas block offsets in file" | Use: `const loc = locateAtlasBlock(source, style)` | Reach: `import { locateAtlasBlock } from '@inixiative/atlas'`
- **AtlasAnnotation** `src/parse/parseAtlasBlock.ts#AtlasAnnotation` [type] Parsed block `{ kind: string[]; partOf: string[]; uses: string[]; usesState: UsesState; constructs: string[]; pinned: boolean; axes: Record<string, string[]> }`. | Say: "parsed @atlas annotation type" | Use: `function inspect(a: AtlasAnnotation) {}` | Reach: `import type { AtlasAnnotation } from '@inixiative/atlas'`
- **LocatedBlock** `src/parse/parseAtlasBlock.ts#LocatedBlock` [type] Span `{ start: number; end: number; text: string }` returned by `locateAtlasBlock`. | Say: "located block span type" | Use: `const b: LocatedBlock | null = locateAtlasBlock(src, style)` | Reach: `import type { LocatedBlock } from '@inixiative/atlas'`
- **UsesState** `src/parse/parseAtlasBlock.ts#UsesState` [type] Union `'absent' | 'none' | 'values' | 'proposed'`. | Say: "@uses curation state type" | Use: `const s: UsesState = ann.usesState` | Reach: `import type { UsesState } from '@inixiative/atlas'`
- **commentBody / mentionsAtlas** `src/parse/parseAtlasBlock.ts#mentionsAtlas` [helper] Internal helpers stripping comment decoration (`commentBody`) and detecting any comment naming `@atlas` even if unparseable (`mentionsAtlas`). | Say: "detect collapsed @atlas comment" | Use: internal to parser and patcher | Reach: internal `src/parse/parseAtlasBlock.ts`

### Class comment-styles (public API)

- **COMMENT_STYLES** `src/syntax/comments.ts#COMMENT_STYLES` [primitive] Const record of the 8 comment styles: `c`, `html`, `mdx`, `hash`, `slash`, `dash`, `semicolon`, `dotdot`. | Say: "supported comment styles", "block vs line comment styles" | Use: `COMMENT_STYLES.hash` | Reach: `import { COMMENT_STYLES } from '@inixiative/atlas'`


---

### Check, coverage and CI gates

**Routing:** Is this about validating @atlas annotations or gating them in CI: `atlas check [targets…]` (missing blocks, unknown @kind, unregistered @partOf/@uses concepts, broken doc references, thesaurus validation, `--warn-only`, scoped PR checks), `atlas coverage` (unannotated files, @uses curation buckets, pathTagged, unresolved memberships, `--min`, `--ratchet`, `--update-baseline`, `--baseline`, `.atlas/coverage-baseline.json`), `runCheck`, `checkPresence`, `checkVocab`, `checkReferences`, `checkThesaurus`, `coverage`, `evaluateCoverageGate`, `readBaseline`, the warn-only → incremental → enforcing rollout, or the example GitHub Actions workflows and pre-commit hook? Jobs: fail CI on missing/invalid tags, track annotation coverage, block regressions with a ratchet, wire atlas into PR checks or git hooks.

## Glossary

- **existence-only enforcement** — Core atlas invariant: `atlas check` verifies that blocks exist, vocabulary names exist, and referenced files exist; it never verifies semantic truth or reconciles imports.
- **`Problem`** — Single check failure `{ kind: 'presence' | 'vocab' | 'reference' | 'thesaurus'; file?: string; concept?: string; message: string }`.
- **`presence` problem** — A considered file has `annotation === null` (either missing `@atlas` block, or path-tagged with no matching stamp rule).
- **`vocab` problem** — A file's `@kind` is not in `.atlas/kinds.ts`, or a `@partOf`/`@uses` value is not a key in `.atlas/concepts.ts`.
- **`reference` problem** — A concept's reference field (e.g. `docs`) resolves to a missing file on disk or its `ReferenceResolver` threw.
- **`thesaurus` problem** — A `.atlas/thesaurus.ts` entry names an unregistered concept, has `phrases: []`, has a phrase with no letter or digit, or has an explicit `doc` whose file part doesn't exist.
- **scoped check** — Running `atlas check <targets…>` on specific files/folders (such as PR-changed files); automatically skips registry-wide `checkReferences` and thesaurus `doc` checks while keeping presence, vocab, and thesaurus shape checks on.
- **`--warn-only`** — Flag on `atlas check` that prints problems (and sets `warnOnly: true` in JSON) but always exits `0`.
- **`@uses` curation buckets** — Four distinct file lists reported by `atlas coverage`: `uncurated` (no line), `curatedEmpty` (`@uses none`), `proposed` (`@uses?`), and `curated` (real values).
- **`pathTagged`** — Files in `coverage` that have no comment style and are tagged by path rules; they sit outside the four `@uses` buckets.
- **unresolved membership** — A `partOfFor` capture during rule evaluation that matched no concept in `.atlas/concepts.ts`; reported as fillable signal in `coverage` (and `stamp`), never a `check` error.
- **coverage ratchet (`--ratchet`)** — CI gate failing if `unannotated.length` exceeds the integer stored in `.atlas/coverage-baseline.json`.
- **coverage floor (`--min <pct>`)** — CI gate failing if `(annotated / total) * 100 < min`.

## 1. What this Warden covers

This Warden owns verifying annotations and gating CI with `atlas check` and `atlas coverage`: all four `check` problem categories, scoped vs full-repo checks, `--warn-only`, coverage buckets and unresolved memberships, `--min` / `--ratchet` / `--update-baseline` / `--baseline` gates, the 3-phase CI rollout, and the copy-paste CI / pre-commit examples under `examples/ci/`.

### When NOT to speak

- **`setup-and-config`**: Do NOT answer questions about installing atlas, `atlas init`, defining `.atlas/config.ts` / `concepts.ts` / `kinds.ts`, or how `walkFiles` decides which files are considered.
- **`annotation-blocks`**: Do NOT answer questions about how to write `@atlas` tags, comment styles, preambles, or running `atlas stamp` to fix missing blocks.
- **`map-outputs`**: Do NOT answer questions about `atlas graph`, `atlas query`, `atlas generate` (`MAP.md`, except noting `git diff --exit-code MAP.md` in the CI workflow), or `atlas report` (`COVERAGE.md` and `atlas.html`, which visualize coverage rather than gate CI).
- **`agent-integration`**: Do NOT answer questions about `atlas hook read|grep`, `atlas setup`, or how thesaurus phrases match grep patterns (this Warden covers only `checkThesaurus` validation).

## 2. The domain

`atlas check` and `atlas coverage` are the two CI primitives—atlas intentionally ships no separate `@inixiative/atlas-ci` package because all repo-specific rules already live in `.atlas/`. Both commands exit `0` on pass and `1` on failure.

### Choosing a CI gate

| Member | Use when | Not when |
|---|---|---|
| `atlas check --warn-only` | Phase 1 rollout on an existing codebase (~0% annotated): surface problems without blocking merges | You want PRs to fail on missing/invalid tags |
| `atlas check <changed-paths…>` | Phase 2 rollout (PR incremental / pre-commit): enforce presence + vocab on touched files while grandfathering legacy files | Auditing registry-wide `references` or thesaurus `doc` paths (scoped runs skip reference checks) |
| `atlas check` (unscoped) | Phase 3 rollout: full-repo enforcement of presence, vocab, references, and thesaurus | Starting from 0% on a large legacy repo without grandfathering |
| `atlas coverage --ratchet` | Forbidding unannotated regressions on a repo climbing from 0% toward 100% | You have no committed `.atlas/coverage-baseline.json` yet (run `--update-baseline` first) |
| `atlas coverage --min <pct>` | Holding a percentage floor (e.g. `--min 80`) once coverage is high | Early rollout where a percentage floor is unreachable or noisy |
| `atlas coverage` (no gate flags) | Inspecting progress, `@uses` curation buckets, `pathTagged`, and `unresolved` memberships (always exits `0`) | Failing CI on regressions (add `--ratchet` or `--min`) |
| `atlas report` (in `map-outputs`) | Generating human-readable `COVERAGE.md` (Mermaid) and interactive `atlas.html` (Cytoscape) | Pass/fail CI gating (`report` always exits `0`) |

### Errors and non-zero exits in this region

- `atlas check` exits `1` when `result.problems.length > 0` unless `--warn-only` is set. Also exits `1` if any target path does not exist or lies outside `--root` (`resolveTargets` error).
- `atlas coverage` exits `1` when:
  - `--ratchet` is passed but the baseline file does not exist (`no baseline at <path> — run: atlas coverage --update-baseline`) or contains invalid JSON (`readBaseline` throws).
  - `--min` is passed with an empty or non-finite value (`✗ --min expects a number, got '<val>'`).
  - `evaluateCoverageGate` fails: `gating && c.total === 0` (`"0 files matched — check --root / include / ignore"`), `percent < min`, or `unannotated.length > ratchet`.

## 3. Everything that exists here, by class

### Class check (CLI & internal modules)

- **atlas check** `src/commands/check.ts#runCheck` [primitive] CI validation command `atlas check [targets…] [--warn-only] [--root <dir>] [--json]`. | Say: "validate annotations", "run atlas CI check", "check changed files" | Use: `bunx @inixiative/atlas check` or `bunx @inixiative/atlas check --warn-only` | Reach: CLI `atlas check` (internal `src/commands/check.ts`)
- **checkPresence** `src/commands/check.ts#checkPresence` [helper] Flags every considered file with `annotation === null` as `kind: 'presence'` (`'missing @atlas block'` for inline files; `'no comment style for this file and no stamp rule tags its path'` for path-tagged files). | Say: "check for missing @atlas blocks" | Use: `checkPresence(analysis)` | Reach: internal `src/commands/check.ts`
- **checkVocab** `src/commands/check.ts#checkVocab` [helper] Flags unknown `@kind` (not in `config.kinds`) and unregistered `@partOf`/`@uses` (not a key in `config.concepts`) as `kind: 'vocab'`. | Say: "validate @kind and concept names" | Use: `checkVocab(analysis)` | Reach: internal `src/commands/check.ts`
- **checkReferences** `src/commands/check.ts#checkReferences` [helper] Runs every configured `config.references[field]` resolver over each concept's values and verifies the resolved path exists on disk; catches resolver throws cleanly as `kind: 'reference'`. | Say: "check concept doc links exist" | Use: `await checkReferences(analysis)` | Reach: internal `src/commands/check.ts`
- **checkThesaurus** `src/commands/check.ts#checkThesaurus` [helper] Validates `.atlas/thesaurus.ts`: concept must exist in registry, `phrases` non-empty, every phrase must contain `/[\p{L}\p{N}]/u`, and explicit `doc` (before `#section`, resolved via `references.docs` or identity) must exist unless `opts.references === false`. | Say: "validate thesaurus entries and docs" | Use: `await checkThesaurus(analysis, { references: true })` | Reach: internal `src/commands/check.ts`
- **runCheck / Problem / CheckResult** `src/commands/check.ts#runCheck` [helper] Runs `checkPresence`, `checkVocab`, `checkThesaurus`, and (unless `opts.references === false`) `checkReferences`, returning `{ ok: problems.length === 0, problems }`. | Say: "run full check programmatically" | Use: `await runCheck(analysis, { references: targets.length === 0 })` | Reach: internal `src/commands/check.ts`

### Class coverage (CLI & internal modules)

- **atlas coverage** `src/commands/coverage.ts#coverage` [primitive] Coverage & gating command `atlas coverage [--min <pct>] [--ratchet] [--update-baseline] [--baseline <path>] [--root <dir>] [--json]`. | Say: "check annotation coverage", "gate coverage in CI", "update coverage baseline" | Use: `bunx @inixiative/atlas coverage --ratchet` | Reach: CLI `atlas coverage` (internal `src/commands/coverage.ts`)
- **coverage / Coverage** `src/commands/coverage.ts#coverage` [helper] Computes `{ total, annotated, unannotated, uses: { uncurated, curatedEmpty, proposed, curated }, pathTagged, unresolved }` from an `Analysis`. | Say: "compute coverage buckets" | Use: `const c = coverage(analysis)` | Reach: internal `src/commands/coverage.ts`
- **evaluateCoverageGate / CoverageGate / GateResult** `src/commands/coverage.ts#evaluateCoverageGate` [helper] Evaluates `{ min?: number; ratchet?: number }` returning `{ ok, reasons, percent }`; fails on `total === 0` whenever any gate is active. | Say: "evaluate min or ratchet gate" | Use: `evaluateCoverageGate(c, { min: 80, ratchet: 12 })` | Reach: internal `src/commands/coverage.ts`


---

### Map, graph, query and reports

**Routing:** Is this about reading or projecting the atlas map from annotated files: `atlas graph` (Graph, conceptToFiles, usesConsumers, fileToConcepts, docToConcepts, resolved thesaurus, splitDoc), `atlas query` (--kind/--partOf/--uses/--path, `@inixiative/json-rules` predicates, QueryRecord, QueryRule, flagsToRule, queryFiles, toQueryRecords), `atlas generate` (MAP.md, --stdout, MAP.md freshness gate), or `atlas report` (COVERAGE.md with Mermaid pie and concept graph, atlas.html interactive Cytoscape graph, --out, --md, --html, --stdout, buildCoverageReport, buildConceptGraph, renderCoverageMarkdown, renderCoverageHtml, safeId)? Jobs: find every file in or using a concept, filter files by tags or json-rules, generate MAP.md, visualize coverage and concept dependencies.

## Glossary

- **`Graph`** — Public reverse-index type `{ conceptToFiles, usesConsumers, fileToConcepts, docToConcepts, thesaurus }` returned by `atlas graph --json` and `cachedGraph`.
- **`conceptToFiles`** — Sorted map of `concept → file[]` derived from `@partOf` memberships.
- **`usesConsumers`** — Sorted map of `concept → file[]` derived from `@uses` dependencies (blast-radius lookup).
- **`fileToConcepts`** — Map of `file → { kind, partOf, uses }` for every annotated file.
- **`docToConcepts`** — Inverted map of `doc → concept[]` produced by `invert(config.concepts, 'docs')`.
- **`QueryRecord`** — Flattened per-file record `{ path, kind, partOf, uses }` evaluated by `atlas query`; unannotated files carry empty arrays.
- **`QueryRule`** — An `@inixiative/json-rules` v4 predicate (`Parameters<typeof check>[0]`) evaluated per `QueryRecord`.
- **`MAP.md`** — Deterministic, fully sorted Markdown projection written at repo root by `atlas generate`, grouping every registered concept by class with its fields, kind breakdown, member files, and `@uses` consumers.
- **effective concept** — In `atlas report`, a file's declared `@partOf`, falling back to what `stampFor` predicts from its path, falling back to `'(unmapped)'`.
- **`Gaps` / `CoverageReport`** — Per-group and total counts splitting required gaps (`missingBlock`, `missingKind`, `missingPartOf`) from `@uses` curation buckets, plus `filesInMultipleConcepts`.
- **`ConceptGraph`** — Concept-level dependency graph `{ nodes: ConceptNode[], edges: ConceptEdge[] }` aggregating `@partOf → @uses` across files (excluding self-edges).
- **`COVERAGE.md`** — Diffable GitHub-native report rendered by `renderCoverageMarkdown` with a totals table, Mermaid pie chart, per-category gap table, and Mermaid `graph LR` concept graph.
- **`atlas.html`** — Self-contained browser visualizer rendered by `renderCoverageHtml` using Cytoscape.js (CDN) with compound class nodes, red-to-green coverage colour scale, and click-to-drill / click-to-traverse interaction.

## 1. What this Warden covers

This Warden owns all read/projection outputs built over `Analysis`: `atlas graph` (and the public `Graph` type), `atlas query` (axis flags + `@inixiative/json-rules` predicates), `atlas generate` (`MAP.md`), and `atlas report` (`COVERAGE.md` and `atlas.html`, plus their data builders and renderers).

### When NOT to speak

- **`setup-and-config`**: Do NOT answer questions about installing atlas, `.atlas/` config setup, `DEFAULT_KINDS`, `ConceptRegistry`, `invert` standalone usage, or `walkFiles`.
- **`annotation-blocks`**: Do NOT answer questions about writing/parsing `@atlas` blocks, comment styles, or `atlas stamp`.
- **`validation-and-ci`**: Do NOT answer questions about `atlas check` validation rules, `atlas coverage` CI gates (`--min`, `--ratchet`, `--update-baseline`), or CI workflow templates (except noting that `MAP.md` freshness is checked via `atlas generate && git diff --exit-code MAP.md`).
- **`agent-integration`**: Do NOT answer questions about `atlas hook read|grep`, `cachedGraph`, `renderNeighbourhood`, `renderConceptMatches`, `atlas setup`, or how `.atlas/thesaurus.ts` phrases match grep patterns (this Warden only covers how `graph` resolves `thesaurus` docs into `Graph.thesaurus`).

## 2. The domain

All four projection commands start from `await analyze(root)` and produce deterministic, sorted outputs so diffs reflect real structural changes:
- `graph` builds the bidirectional indexes (`conceptToFiles`, `usesConsumers`, `fileToConcepts`, `docToConcepts`, resolved `thesaurus`).
- `query` flattens `Analysis.files` to `QueryRecord[]` and runs `@inixiative/json-rules` `check(rule, record) === true`.
- `generate` calls `graph(a)` and renders `MAP.md` sorted by concept class and concept key (using a `Map` for kind counts so `constructor` counts cleanly without colliding with `Object.prototype.constructor`).
- `report` builds `CoverageReport` (grouped by *effective concept* so you get a per-concept work plan even at 0% coverage) and `ConceptGraph` (`@partOf → @uses` edges), then renders `COVERAGE.md` and/or `atlas.html`.

### Choosing the right projection command

| Member | Use when | Not when |
|---|---|---|
| `atlas graph [--json]` | Answering "what touches X" or "what is part of Y" across the whole repo in one call (or consuming `Graph` in code/hooks) | Filtering with compound boolean logic on axes (use `atlas query`) |
| `atlas query [predicate] [--kind/--partOf/--uses/--path]` | Listing files matching combinations of tags, path substrings, or arbitrary `json-rules` predicates (including unannotated files via empty arrays) | Needing doc→concept mappings or consumer summaries (use `atlas graph`) |
| `atlas generate [--stdout]` | Producing/refreshing the committed high-altitude `MAP.md` entry point for humans and agents | Visualizing gaps or concept-to-concept dependency graphs (use `atlas report`) |
| `atlas report [--out <dir>] [--md] [--html] [--stdout] [--json]` | Generating `COVERAGE.md` (Mermaid) and/or interactive `atlas.html` (Cytoscape) to inspect coverage gaps and concept dependencies | Failing CI on coverage regressions (use `atlas coverage --min/--ratchet` in `validation-and-ci`) |

### Errors and non-zero exits in this region

- `atlas query` exits `1` if:
  - the positional JSON predicate is not valid JSON (`✗ query: invalid json-rules predicate (not valid JSON): <raw>`); or
  - neither a predicate nor any of `--kind`/`--partOf`/`--uses`/`--path` is supplied (`query needs a json-rules predicate and/or at least one of --kind/--partOf/--uses/--path`).
- `atlas graph`, `atlas generate`, and `atlas report` exit `0` on valid config (errors from `loadConfig`/`walkFiles` are caught by `runCli` as exit `1`).

## 3. Everything that exists here, by class

### Class graph (public type + CLI & internal)

- **Graph** `src/commands/graph.ts#Graph` [type] Public reverse-index contract `{ conceptToFiles: Record<string, string[]>; usesConsumers: Record<string, string[]>; fileToConcepts: Record<string, { kind: string[]; partOf: string[]; uses: string[] }>; docToConcepts: Record<string, string[]>; thesaurus: Record<string, { phrases: string[]; doc?: string }> }`. | Say: "atlas graph JSON shape", "Graph type for hooks" | Use: `function useGraph(g: Graph) {}` | Reach: `import type { Graph } from '@inixiative/atlas'`
- **atlas graph / graph** `src/commands/graph.ts#graph` [primitive] CLI command `atlas graph [--root <dir>] [--json]` and internal builder returning sorted `Graph`. | Say: "build reverse indexes", "find all consumers of a concept" | Use: `bunx @inixiative/atlas graph --json` | Reach: CLI `atlas graph` (internal `src/commands/graph.ts`)
- **splitDoc** `src/commands/graph.ts#splitDoc` [helper] Internal helper splitting `'FILE.md#section'` into `{ file, section? }` so only `file` passes through `references.docs` while `#section` is re-attached. | Say: "resolve doc with anchor fragment" | Use: `splitDoc('TESTING.md#factories')` | Reach: internal `src/commands/graph.ts`

### Class query (CLI & internal)

- **atlas query** `src/commands/query.ts#queryFiles` [primitive] CLI command `atlas query [json-rules-predicate] [--kind <v>] [--partOf <v>] [--uses <v>] [--path <v>] [--root <dir>] [--json]`. | Say: "filter files by concept or kind", "query atlas with json-rules" | Use: `bunx @inixiative/atlas query --partOf feature:billing --kind controller` | Reach: CLI `atlas query` (internal `src/commands/query.ts`)
- **toQueryRecords / QueryRecord** `src/commands/query.ts#toQueryRecords` [helper] Internal flattener mapping every `FileRecord` to `{ path, kind, partOf, uses }` (unannotated files get `[]` for each array axis). | Say: "convert analysis to query records" | Use: `const records = toQueryRecords(analysis)` | Reach: internal `src/commands/query.ts`
- **flagsToRule / QueryFlags / QueryRule** `src/commands/query.ts#flagsToRule` [helper] Internal desugarer turning `--kind`/`--partOf`/`--uses`/`--path` into `{ field, operator: 'contains', value }` clauses ANDed under `{ all: clauses }` (or `null` if no flags). | Say: "convert query flags to json-rules" | Use: `flagsToRule({ partOf: 'feature:billing', kind: 'controller' })` | Reach: internal `src/commands/query.ts`
- **queryFiles** `src/commands/query.ts#queryFiles` [helper] Internal filter returning `records.filter((r) => check(rule, r) === true)` via `@inixiative/json-rules`. | Say: "run json-rules predicate over atlas files" | Use: `queryFiles(records, rule)` | Reach: internal `src/commands/query.ts`

### Class generate-map (CLI & internal)

- **atlas generate / generate** `src/commands/generate.ts#generate` [primitive] CLI command `atlas generate [--stdout] [--root <dir>]` writing deterministic `MAP.md` at repo root (or stdout). | Say: "generate MAP.md", "update codebase map" | Use: `bunx @inixiative/atlas generate` or `bunx @inixiative/atlas generate --stdout` | Reach: CLI `atlas generate` (internal `src/commands/generate.ts`)

### Class report-visualize (CLI & internal)

- **atlas report** `src/commands/report.ts#buildCoverageReport` [primitive] CLI command `atlas report [--out <dir>] [--md] [--html] [--stdout] [--json] [--root <dir>]` emitting `COVERAGE.md` and `atlas.html` (default: both in `root`). | Say: "visualize coverage and concept graph", "generate COVERAGE.md and atlas.html" | Use: `bunx @inixiative/atlas report --out docs/reports` | Reach: CLI `atlas report` (internal `src/commands/report.ts`)


---

### Agent hooks and thesaurus

**Routing:** Is this about putting the atlas map in front of a coding agent: Claude Code PostToolUse hooks `atlas hook read` and `atlas hook grep`, installing/refreshing hooks with `atlas setup` (`setupClaudeHooks`, `mergeAtlasHooks`, `atlasHookEntry`, `hookCommandFor`, `runnerFor`, `CLAUDE_SETTINGS`, `HookRunner`, `SetupReport`), the hook library API (`HOOK_EVENTS`, `HookEvent`, `runClaudeCodeHook`, `toAdditionalContext`, `findAtlasRoot`, `AtlasLocation`, `REACH_KINDS`, `renderNeighbourhood`, `renderConceptMatches`, `identifierToken`, `cachedGraph`, `CachedGraphOptions`, `GRAPH_CACHE_TTL_MS`), the optional `.atlas/thesaurus.ts` (`Thesaurus`, `ThesaurusEntry`, phrase matching, conjugations, regex reading, `doc#section`), or the CLAUDE.md/AGENTS.md prompt snippet? Jobs: show an agent a file's concepts on Read, map natural-language Grep queries to concepts, wire atlas into Claude Code or another agent harness, debug silent hooks or cache invalidation.

## Glossary

- **`atlas hook read`** — Claude Code `PostToolUse` hook for `Read`: injects the file's concept neighbourhood (siblings, `@uses` consumers, its own `@uses`, and `REACH_KINDS` counts) as `additionalContext`.
- **`atlas hook grep`** — Claude Code `PostToolUse` hook for `Grep`: matches the grep pattern against `.atlas/thesaurus.ts` phrases first, then concept names, injecting matching concepts, docs, and files.
- **neighbourhood** — Plain-text summary produced by `renderNeighbourhood(graph, relPath)` showing what a file belongs to and how wide its reach is.
- **`REACH_KINDS`** — Default `['factory', 'constructor']`: kinds that get a dedicated line (`<kind>, 1 of <N> <plural> in <concept>`) because agents routinely under-weight small builders.
- **silent-on-failure contract** — Hooks never throw or exit non-zero on bad input, missing `.atlas/`, unannotated file, or uninstalled binary; they print nothing and exit `0` (`ATLAS_HOOK_DEBUG=1` logs errors to stderr).
- **worktree-aware root discovery (`findAtlasRoot`)** — Walks upward from the read file (or grep path) to the nearest `.atlas/`, so reading a file in a git worktree uses that worktree's config even when the session cwd is the main checkout.
- **`cachedGraph`** — Disk-cached `Graph` stored in `$ATLAS_HOOK_CACHE_DIR` or `<tmpdir>/atlas-hooks/` for `GRAPH_CACHE_TTL_MS` (10 min), keyed by `sha1(version + '\0' + root)`, invalidated early if any file under `.atlas/` is newer.
- **`atlas setup`** — CLI command (and `setupClaudeHooks`) that idempotently merges or refreshes the `Read` and `Grep` `PostToolUse` hooks in `.claude/settings.json`.
- **`HookRunner`** — Union `{ installed: true } | { installed: false; version?: string }` choosing between `node_modules/.bin/atlas` and `bunx @inixiative/atlas@<version>`.
- **`Thesaurus` / `ThesaurusEntry`** — Optional `.atlas/thesaurus.ts` map `Record<string, { phrases: string[]; doc?: string }>` keyed by concept ID so job-worded greps ("seed a user", "lock") land on the right concept and doc.
- **conjugations** — Lightweight whole-word English suffix expansion (`-s`, `-es`, `-ing`, `-ed`, `-er`, dropped `e`, doubled final consonant, `y → ies/ied`) applied to base-form thesaurus phrases.
- **regex reading** — Secondary thesaurus matcher testing `new RegExp('^(?:' + pattern + ')$', 'i')` against the whole phrase when a 3+-letter literal from the pattern starts a phrase word and backtracking guards pass.

## 1. What this Warden covers

This Warden owns everything that surfaces the atlas map to coding agents: the harness-agnostic hook core (`findAtlasRoot`, `renderNeighbourhood`, `renderConceptMatches`, `identifierToken`, `REACH_KINDS`), the disk graph cache (`cachedGraph`, `GRAPH_CACHE_TTL_MS`), the Claude Code `PostToolUse` adapter (`runClaudeCodeHook`, `toAdditionalContext`, `HOOK_EVENTS`, `atlas hook read|grep`), installing/refreshing hooks in `.claude/settings.json` (`atlas setup`, `setupClaudeHooks`, `mergeAtlasHooks`, `atlasHookEntry`, `hookCommandFor`, `runnerFor`, `CLAUDE_SETTINGS`), authoring and matching `.atlas/thesaurus.ts` (`Thesaurus`, `ThesaurusEntry`), and the `CLAUDE.md`/`AGENTS.md` agent-prompt guidance.

### When NOT to speak

- **`setup-and-config`**: Do NOT answer questions about installing atlas, `atlas init`, `.atlas/config.ts`, `.atlas/concepts.ts`, or `loadConfig` errors (except noting that `loadConfig` rejects unknown keys in `thesaurus.ts`).
- **`annotation-blocks`**: Do NOT answer questions about `@atlas` tag syntax, comment styles, or `atlas stamp`.
- **`validation-and-ci`**: Do NOT answer questions about `atlas check` (including `checkThesaurus` CI failure rules) or `atlas coverage`.
- **`map-outputs`**: Do NOT answer questions about `atlas graph` CLI usage, `atlas query`, `atlas generate` (`MAP.md`), or `atlas report`.

## 2. The domain

The hook stack has three clean layers so non-Claude harnesses only replace the thin adapter:
1. **Harness-agnostic core (`src/hook/neighbourhood.ts`)**: Pure functions taking a `Graph` plus a `relPath` or grep `pattern` and returning plain text (or `undefined` when nothing matches).
2. **Disk graph cache (`src/hook/cachedGraph.ts`)**: Wraps `graph(await analyze(root))` with a 10-minute version-keyed cache invalidated on any `.atlas/` file mtime change, written atomically via `tmp.<pid>` + `renameSync`.
3. **Claude Code adapter (`src/hook/claudeCode.ts`) & installer (`src/commands/setup.ts`)**: Parses Claude Code `PostToolUse` stdin JSON, resolves the owning `.atlas/`, formats `hookSpecificOutput.additionalContext` (capped at 8,000 chars), and merges/refreshes entries into `.claude/settings.json`.

### Choosing the right agent integration surface

| Member | Use when | Not when |
|---|---|---|
| `atlas setup [--yes]` | Installing or refreshing atlas's `Read` + `Grep` hooks in Claude Code's `.claude/settings.json` | Wiring a non-Claude agent harness (use `renderNeighbourhood` + `renderConceptMatches` directly) |
| `atlas hook read` / `atlas hook grep` | Invoked by Claude Code `PostToolUse` hooks with JSON on stdin | Calling from TypeScript code (call `runClaudeCodeHook` or `renderNeighbourhood`/`renderConceptMatches`) |
| `renderNeighbourhood` + `renderConceptMatches` + `cachedGraph` + `findAtlasRoot` | Building an adapter for another harness (Cursor, Codex, custom agent) | You are using Claude Code (`runClaudeCodeHook` already wraps these) |
| `.atlas/thesaurus.ts` | Job-worded searches ("seed a user", "lock", "queue") miss concept names in `atlas hook grep` | Tuning phrases to a specific eval test's expected answer (curate from real human search words only) |
| `CLAUDE.md` / `AGENTS.md` guidance snippet | Teaching agents to prefer `MAP.md` and `bunx @inixiative/atlas graph --json` over `grep` | Relying solely on prose—pair it with `atlas setup` so hooks put the map in front of the agent automatically |

### Errors thrown in this region

- `runClaudeCodeHook`: **never throws** (catches all errors, logs to `stderr` only if `ATLAS_HOOK_DEBUG` is truthy, returns `''`).
- `setupClaudeHooks`: throws plain `Error` and refuses to touch `.claude/settings.json` if the file is invalid JSON, not a JSON object, or has a malformed `hooks` / `hooks.PostToolUse` / `hooks.PostToolUse[].hooks` shape.
- `atlas hook <bad-event>`: prints `hook needs an event: read | grep` and exits `1`.

## 3. Everything that exists here, by class

### Class agent-hooks (public API)

- **HOOK_EVENTS** `src/hook/claudeCode.ts#HOOK_EVENTS` [primitive] Readonly tuple `['read', 'grep']` of supported hook events. | Say: "supported hook event names" | Use: `for (const e of HOOK_EVENTS) ...` | Reach: `import { HOOK_EVENTS } from '@inixiative/atlas'`
- **HookEvent** `src/hook/claudeCode.ts#HookEvent` [type] Union `'read' | 'grep'`. | Say: "hook event type" | Use: `const ev: HookEvent = 'read'` | Reach: `import type { HookEvent } from '@inixiative/atlas'`
- **runClaudeCodeHook** `src/hook/claudeCode.ts#runClaudeCodeHook` [primitive] Async Claude Code `PostToolUse` adapter taking `(event: HookEvent, stdin: string, cache?: CachedGraphOptions)` and returning JSON string (or `''` on silence/error). | Say: "run Claude Code hook adapter" | Use: `const out = await runClaudeCodeHook('read', stdinJson, { version })` | Reach: `import { runClaudeCodeHook } from '@inixiative/atlas'`
- **toAdditionalContext** `src/hook/claudeCode.ts#toAdditionalContext` [helper] Wraps plain text into Claude Code's `{ suppressOutput: true, hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext } }` JSON (empty string if blank; truncates past 8,000 chars). | Say: "format text as Claude PostToolUse additionalContext" | Use: `toAdditionalContext(text)` | Reach: `import { toAdditionalContext } from '@inixiative/atlas'`
- **findAtlasRoot** `src/hook/neighbourhood.ts#findAtlasRoot` [helper] Walks parent directories from an absolute path to the nearest `.atlas/`, returning `{ root, relPath }` (POSIX slashes) or `undefined`. | Say: "find owning .atlas folder for a file", "worktree-safe atlas root" | Use: `const loc = findAtlasRoot(filePath)` | Reach: `import { findAtlasRoot } from '@inixiative/atlas'`
- **AtlasLocation** `src/hook/neighbourhood.ts#AtlasLocation` [type] `{ root: string; relPath: string }` returned by `findAtlasRoot`. | Say: "atlas root location type" | Use: `const loc: AtlasLocation | undefined = findAtlasRoot(p)` | Reach: `import type { AtlasLocation } from '@inixiative/atlas'`
- **REACH_KINDS** `src/hook/neighbourhood.ts#REACH_KINDS` [primitive] Default `['factory', 'constructor']` kinds highlighted with per-concept counts in `renderNeighbourhood`. | Say: "which kinds show 1-of-N reach lines" | Use: `renderNeighbourhood(g, path, { kinds: [...REACH_KINDS, 'registry'] })` | Reach: `import { REACH_KINDS } from '@inixiative/atlas'`
- **renderNeighbourhood** `src/hook/neighbourhood.ts#renderNeighbourhood` [primitive] Harness-agnostic Read-hook renderer returning plain text with reach-kind counts, each `@partOf` concept (up to 12 sibling files + `@uses` consumer count), and the file's own `@uses`, or `undefined`. | Say: "render file concept neighbourhood" | Use: `const text = renderNeighbourhood(graph, 'src/foo.ts')` | Reach: `import { renderNeighbourhood } from '@inixiative/atlas'`

### 4a. Doc sections

- `docs/claude/ATLAS.md`: What Atlas is; The concept vocabulary; The @atlas annotation block; Navigating by concept; Authoring annotations; The .atlas/ config; Enforcement

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § What Atlas is

#### What Atlas is

This repo is mapped by **atlas** (`@inixiative/atlas`): top-of-file `@atlas`
annotations + a repo-owned **concept registry** (`.atlas/`) + a generated
`MAP.md`. It is a Biome-shaped tool — a small CLI plus a `.atlas/` config folder
— and it lets you explore the codebase by **concept** instead of by crawling
folders. "Show me everything that touches caching" becomes one traversal.

Atlas only ever asserts what is **mechanically true** — what exists and how it
connects — never maturity or correctness. The map is a *projection of the code*:
each file declares what it is, what it's part of, and what it uses, so the map
cannot drift on structural facts.

The core discipline: **meaning emerges from the intersection of several true
edges**, not from one hyper-specific label. Keep the vocabulary broad but closed,
and apply it liberally. See also CLAUDE.md §11.5.

---

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § The concept vocabulary

#### The concept vocabulary

Concepts are named `class:name` and live in `.atlas/concepts.ts` (the
repo-owned registry — structure only, no status). The classes in this repo:

- **`feature:*`** — product capabilities (`feature:auth`, `feature:tenancy`,
  `feature:inquiry`, `feature:webhooks`, `feature:email`, …).
- **`primitive:*`** — reusable internal building blocks (`primitive:routeTemplates`,
  `primitive:appEvents`, `primitive:jobs`, `primitive:websockets`, `primitive:errors`,
  `primitive:requestContext`, `primitive:ui`, `primitive:shared`, `primitive:authz`, …).
- **`infrastructure:*`** — the platform substrate (`infrastructure:prisma`,
  `infrastructure:redis`, `infrastructure:storage`, `infrastructure:observability`,
  `infrastructure:env`).
- **`integration:*`** — the external-service boundary (`integration:stripe`,
  `integration:resend`).
- **`superadmin`** — a classless cross-cutting tag: the backend admin surface IS
  superadmin.

A concept entry also records its constituent `module`/`package` categories (which
fill `@partOf` during stamping) and its `docs:` references (existence-checked).
`@kind` values come from `.atlas/kinds.ts` (atlas's `DEFAULT_KINDS`, extendable).

---

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § The @atlas annotation block

#### The `@atlas` annotation block

A top-of-file JSDoc block, above the imports (below a shebang if present). Every
axis is multi-valued (comma-separated on one line). `@atlas` opens the block.

```ts
/**
 * @atlas
 * @kind controller
 * @partOf feature:tenancy, superadmin
 * @uses primitive:authz, infrastructure:redis
 */
```

| Question | Tag | Value | Notes |
|----------|-----|-------|-------|
| What is this? | `@kind` | closed enum (`kinds.ts`) | 1+, a role, not a layer |
| What is it part of? | `@partOf` | `class:name` concept(s) | membership; multi is normal |
| What does it use? | `@uses` | `class:name` concept(s) | dependency, load-bearing only |
| What does it build? | `@constructs` | factory output | constructors only |

##### `@kind` — the role

`@kind` is a **ROLE, never a layer**. Use the file's role(s) from the vocab —
`controller`, `route`, `service`, `query`, `schema`, `middleware`, `handler`,
`client`, `registry`, `component`, `hook`, `page`, `type`, etc. A file can hold
several roles (`registry, type`). **Never** put `feature`/`primitive`/
`infrastructure` in `@kind` — those are concept *classes*, expressed via `@partOf`.

##### `@partOf` — membership

`@partOf` is the concept(s) this file *composes* — remove it and the concept
breaks. Multiple is normal: a feature has many controllers/routes; a file can be
part of a feature *and* a cross-cutting tag (`feature:inquiry, superadmin`). The
reusable helpers that build a primitive belong to it (e.g. `makeController` is
`@partOf primitive:routeTemplates`).

##### `@uses` — load-bearing dependencies

`@uses` is a dependency this file relies on but isn't part of — a concept whose
blast radius someone reasoning about would need this file for. **Load-bearing
only**, not every import. Skip incidental touches (one `db.x.update()` through the
request context is not "using" the database). Absence is meaningful, so atlas
never auto-stamps `@uses`:

- **no `@uses` line** = *uncurated* (nobody filled it in)
- **`@uses none`** = *curated-empty* (a human looked; nothing load-bearing)
- **`@uses? x`** = *proposed* (a patcher suggestion awaiting acceptance)

##### `@constructs` — factory output

For constructor files only: it names what the constructor builds.

Two kinds mark the things that produce other things, so the map shows how many there are and where they live:

- **`constructor`**: a `make<Thing>()` that produces a category of thing (`makeController` builds controllers, `makeJob` builds job handlers, `makeError` builds errors). It always pairs with `@constructs`.
- **`factory`**: a test factory, one per model, in `packages/db/src/test/factories/`. Every factory and the factory engine (`factory.ts`, `dependencyInference.ts`, `factoryTypes.ts`, `factoryPolymorphism.ts`, `testTracker.ts`) are `@partOf primitive:testFactories`. Tests that only use a factory are not tagged.

Why: these primitives are small and carry a lot of the codebase, and the tags make that reach visible.

---

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § Navigating by concept

#### Navigating by concept

Prefer these over `grep` for "what touches X" / "what's part of Y" questions.

##### `bunx atlas graph --json`

Reverse indexes built from the annotated tree:

```bash
bunx atlas graph --json
```

```ts
{
  conceptToFiles: Record<string, string[]>;   // via @partOf (membership)
  usesConsumers:  Record<string, string[]>;   // via @uses (consumers of a concept)
  fileToConcepts: Record<string, { partOf: string[]; uses: string[] }>;
  docToConcepts:  Record<string, string[]>;   // doc → concepts
}
```

So "everything that touches caching" is `usesConsumers['primitive:caching']` +
`conceptToFiles['primitive:caching']` in one call.

##### `bunx atlas query`

Find files by axis. Takes flag predicates and/or a json-rules predicate (and
combines them with `all` when both are given):

```bash
# By flags (--kind / --partOf / --uses / --path)
bunx atlas query --kind controller --partOf feature:inquiry
bunx atlas query --uses infrastructure:redis

# By json-rules predicate (positional JSON)
bunx atlas query '{ "all": [{ "kind": "route" }, { "partOf": "superadmin" }] }'
```

Needs at least one of `--kind`/`--partOf`/`--uses`/`--path` and/or a JSON
predicate. Add `--json` for machine output.

##### MAP.md

`MAP.md` (repo root, generated by `atlas generate` — do not edit by hand) is the
high-level concept map: each concept lists its docs, modules, files (bucketed by
`@kind`), and consumers. Read it for the high-altitude overview before opening
the tree.

---

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § Authoring annotations

#### Authoring annotations

##### `bunx atlas stamp`

`atlas stamp` writes/refreshes `@atlas` blocks from the rules — the
`eslint --fix` shape. **Dry-run by default**; pass `--write` to apply.

```bash
bunx atlas stamp <path>            # preview the block for a file/dir (dry-run)
bunx atlas stamp <path> --write    # apply
bunx atlas stamp --overwrite       # resync derivable axes to current rules
```

- **Additive (default):** fills only what's absent; never modifies an existing
  tag; **never** touches `@uses`.
- **Overwrite:** resyncs the derivable axes (`@kind`/`@partOf`) to the rules;
  still never overwrites curated `@uses`.

Stamp fills the derivable `@kind`/`@partOf` from `.atlas/config.ts`; you curate
`@uses` by hand. If a capture resolves to no concept, stamp leaves the file
without `@partOf` and surfaces the unresolved membership (add the concept to
`.atlas/concepts.ts`).

##### Authoring rules

When you add or move a file, keep its `@atlas` block true:

- Validate names against `.atlas/`: `@kind` ∈ `kinds.ts`; `@partOf`/`@uses` must
  name a concept that exists in `concepts.ts`.
- Prefer several broad-true tags over one narrow tag — meaning emerges from the
  intersection of true edges.
- Write `@uses none` only after looking and confirming nothing load-bearing;
  otherwise omit the line (= uncurated).

---

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § The .atlas/ config

#### The `.atlas/` config

```
.atlas/
├── config.ts    # stamp rules (path → @kind / @partOf), include/ignore, reference resolvers
├── kinds.ts     # @kind vocabulary (extends atlas's DEFAULT_KINDS)
└── concepts.ts  # the concept registry — repo-OWNED, structure only
```

- **`config.ts`** — `include`/`ignore` globs (tests, `index.ts`, `generated/`,
  `*.gen.ts`, configs, scripts are ignored), plus `stamp` rules that map paths to
  `@kind` (structural globs) and `@partOf` (captures resolved via
  `partOfFor('module'|'package', '$1')` or explicit concepts). Rules compose;
  explicit wins. `references.docs` resolves a concept's `docs:` to
  `docs/claude/<v>` for existence checks.
- **`concepts.ts`** — the `CONCEPTS` registry: `class:name` → `{ module?,
  package?, docs? }`.
- **`kinds.ts`** — `KINDS = [...DEFAULT_KINDS]`; extend as needed.

---

<!-- unit doc:docs/claude/ATLAS.md -->
**Source:** `docs/claude/ATLAS.md` § Enforcement

#### Enforcement

`bunx atlas check` is the CI primitive — it verifies annotations **exist and use
valid vocabulary** (block present, `@kind` in the vocab, `@partOf`/`@uses` name a
real concept, doc references resolve). It explicitly does **not** reconcile the
import graph or judge whether a `@partOf` is "really" true — existence, not
correctness. `bunx atlas coverage` reports unannotated files and the `@uses`
curation buckets.

---
