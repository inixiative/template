# Init Script - Architecture & Patterns

<!-- toc:start -->

## Contents

- [Direction: pre-launch → launched (in progress)](#direction-pre-launch--launched-in-progress)
- [Architecture Overview](#architecture-overview)
- [Core Patterns](#core-patterns)
  - [1. Root-Level Config State (Context Provider)](#1-root-level-config-state-context-provider)
  - [2. Manual Sync Triggers (No Polling)](#2-manual-sync-triggers-no-polling)
  - [3. Cache Busting on Imports](#3-cache-busting-on-imports)
  - [4. Derived State with useMemo](#4-derived-state-with-usememo)
  - [5. Composable Prompts (ALWAYS Use This!)](#5-composable-prompts-always-use-this)
  - [6. Clean Status Lists](#6-clean-status-lists)
  - [7. Suppress Console Logs in Tasks](#7-suppress-console-logs-in-tasks)
  - [8. Always Fetch from Source, Never Trust Props](#8-always-fetch-from-source-never-trust-props)
  - [9. Retry Logic for Async Initialization](#9-retry-logic-for-async-initialization)
  - [10. Async Exec for Smooth Animations](#10-async-exec-for-smooth-animations)
  - [11. Provider Calls Go Through `@inixiative/infra`](#11-provider-calls-go-through-inixiativeinfra)
  - [12. Token Input Flow with Proper State Management](#12-token-input-flow-with-proper-state-management)
  - [13. Atomic Progress Flags + Idempotent API Calls](#13-atomic-progress-flags--idempotent-api-calls)
  - [14. OrgSelector Always Requires onCancel](#14-orgselector-always-requires-oncancel)
  - [15. Interactive User Prompts for Required Input](#15-interactive-user-prompts-for-required-input)
  - [16. State Management Standards](#16-state-management-standards)
    - [ViewState - UI Navigation Only](#viewstate---ui-navigation-only)
    - [SetupState - Business Logic State](#setupstate---business-logic-state)
    - [Boolean Flags - Execution State](#boolean-flags---execution-state)
    - [Complete Example](#complete-example)
    - [Animation/Loading State Pattern](#animationloading-state-pattern)
  - [17. Bun-Native Resume Tests with VCR Fixtures](#17-bun-native-resume-tests-with-vcr-fixtures)
- [Resource Naming](#resource-naming)
- [File Structure](#file-structure)
- [Creating a New Task View](#creating-a-new-task-view)
  - [1. Create View Component](#1-create-view-component)
  - [2. Create Task Function](#2-create-task-function)
  - [3. Wire Up in App](#3-wire-up-in-app)
- [Key Takeaways](#key-takeaways)

<!-- toc:end -->

**Location:** `init/`

Automated infrastructure provisioning via Terminal UI (Ink). Full implementation guide for INFRA-001 ticket.

**Current implementation notes:**
- Source of truth now lives under `init/**` plus root-level `project.config.ts`
- Persist only atomic progress flags: one flag = one idempotent, externally verifiable provider fact
- Views may group atomic flags into friendlier UI labels like `Bootstrap ready (4/6)`
- Task coverage uses Bun-native tests plus fixture-backed VCR helpers under `init/tests/`
- Launch is part of the init flow: preflight checks gate flipping `launched = true`

## Direction: pre-launch → launched (in progress)

Init provisions a project in two phases, and Launch is the cut-over between them.

**Pre-launch:** every deployed database is disposable. Releases push the schema (`prisma db push --accept-data-loss`), `setup.sh` pushes and seeds, and a provider task may be re-run or reset. The TUI (`bun run init`) and the headless `init:agent` both work here.

**Launched:** nothing may clobber a database again. Releases apply committed migrations only (`prisma migrate deploy`), schema changes go through `db:migrate`, and `setup.sh` skips push and seed. Details: [DATABASE.md](DATABASE.md#schema-changes-push-before-launch-migrations-after).

**Launch** (`init/tasks/launch.ts`, `LaunchView`) runs preflight checks over the required sections, creates the baseline migration (`prisma/migrations/0_init`), checks each deployed database matches the schema and records the baseline as applied there, then flips `launched = true` in `project.config.ts` (the baseline steps land with [#197](https://github.com/inixiative/template/pull/197)).

| Piece | Status |
|-------|--------|
| Launch preflight + flag, `setup.sh` guard, `release.sh` branch on the flag | Built |
| Baseline migration created and recorded on deployed databases at launch | [#197](https://github.com/inixiative/template/pull/197) |
| A deploy hook that runs `scripts/db/release.sh` (Railway pre-deploy) | Not built: deployed schema is released by hand |
| Launch from the headless `init:agent` | Not built (`init:agent` covers project, Infisical, PlanetScale, Railway, `--section=monitoring`) |
| Post-launch Vercel preview deploys per PR | Not built (`LaunchView` lists it as a post-launch TODO) |
| `scripts/setup/init.sh` | TODO stub, superseded by `init/`; not run by anything |

Provider coverage today: options marked `implemented: true` in `init/providers.ts` (Vercel, Cloudflare Pages, PlanetScale, Railway Postgres, Railway API/worker/Redis, Resend, no email) plus the tasks every project runs (project config, Infisical, Railway Buckets, Bouncer, monitoring). Netlify, Neon, Supabase, Fly.io, Render, Upstash, Postmark and SES are listed but cannot be selected; Optional Integrations, DNS, Database Seeding, GitHub Actions and Documentation Generation are menu items with no task.

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│ app.tsx (ConfigProvider wraps everything)          │
│  ├─ Prerequisites (CLI checks)                      │
│  ├─ MainMenu (task selection)                       │
│  └─ Task Views (Infisical, PlanetScale, etc.)       │
│      └─ Call tasks/ functions with syncConfig       │
└─────────────────────────────────────────────────────┘

State Flow:
  1. Task modifies config file (markComplete)
  2. Task calls syncConfig()
  3. Context re-reads config (cache-busted)
  4. All views auto-update (derived state)
```

---

## Core Patterns

### 1. Root-Level Config State (Context Provider)

**Pattern:** Single source of truth for project config, shared across all views via Context.

**Location:** `init/utils/configState.tsx`

```typescript
// Provider wraps the entire app
<ConfigProvider>
  <App />
</ConfigProvider>

// Views consume config
const { config, syncConfig } = useConfig();
```

**Why:**
- ✅ No prop drilling
- ✅ Single read of config file
- ✅ All views auto-update when config changes
- ✅ No polling needed

**Implementation:**
```typescript
type ConfigContextType = {
  config: ProjectConfig | null;
  syncConfig: () => Promise<void>;
};

export const ConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<ProjectConfig | null>(null);

  const syncConfig = useCallback(async () => {
    const cfg = await fetchProjectConfig();
    setConfig(cfg);
  }, []);

  // Initial load
  useEffect(() => {
    syncConfig();
  }, [syncConfig]);

  return (
    <ConfigContext.Provider value={{ config, syncConfig }}>
      {children}
    </ConfigContext.Provider>
  );
};
```

### 2. Manual Sync Triggers (No Polling)

**Pattern:** Tasks call `syncConfig()` after each step completes. No automatic polling.

**Why:**
- ✅ More efficient (only sync when needed)
- ✅ Instant updates (no 500ms delay)
- ✅ Simpler code (no intervals to manage)

**Implementation:**
```typescript
// Task function receives syncConfig callback
export const setupInfisical = async (
  orgId: string,
  onStepComplete?: () => Promise<void>
): Promise<...> => {
  // Step 1
  markComplete('infisical', 'selectOrg');
  await onStepComplete?.(); // Trigger config re-read

  // Step 2
  markComplete('infisical', 'createProject');
  await onStepComplete?.(); // Trigger config re-read

  // ... etc
};

// View passes syncConfig to task
const runSetup = async (orgId: string) => {
  setRunning(true);
  await setupInfisical(orgId, syncConfig); // Pass callback
  await syncConfig(); // Final refresh
  setRunning(false);
};
```

### 3. Cache Busting on Imports

**Pattern:** Add timestamp query param to dynamic imports to bypass Node/Bun module cache.

**Location:** `init/utils/fetchProjectConfig.ts`

**Why:**
- Config file is `.ts`, loaded via `import()`
- Dynamic imports are cached by Node/Bun
- Without cache busting, repeated reads return stale data

**Implementation:**
```typescript
export const fetchProjectConfig = async (): Promise<ProjectConfig> => {
  const configPath = join(process.cwd(), 'project.config.ts');

  // Bust import cache with timestamp to get fresh config
  const module = await import(configPath + '?t=' + Date.now());
  return module.projectConfig;
};
```

### 4. Derived State with useMemo

**Pattern:** Derive view state from config immediately (no useState delay).

**Why:**
- ✅ No flash/flicker on mount
- ✅ Always in sync with config
- ✅ No need to manually update

**Implementation:**
```typescript
// ❌ Bad: useState causes delay/flash
const [setupState, setSetupState] = useState<SetupState>('new');
useEffect(() => {
  if (!config) return;
  setSetupState(detectSetupState(config)); // Delay = flash
}, [config]);

// ✅ Good: useMemo derives instantly
const setupState = useMemo(
  () => config ? detectSetupState(config) : 'new',
  [config]
);
```

### 5. Composable Prompts (ALWAYS Use This!)

**⚠️ CRITICAL:** Never hardcode prompt text like "Press Enter..." or "Use ↑/↓...". Always use the `prompt()` helper.

**Pattern:** Define action commands once, compose them in consistent order.

**Location:** `init/utils/prompts.ts`

**Why:**
- ✅ Consistent ordering across all views
- ✅ DRY - no repeated prompt strings
- ✅ Easy to add new commands

**Implementation:**
```typescript
type Command = 'navigate' | 'select' | 'enter' | 'restart' | 'cancel' | 'exit';

// Define text for each command
const COMMAND_TEXT: Record<Command, string> = {
  navigate: 'Use ↑/↓ to navigate',
  select: 'Enter to select',
  enter: 'Enter to continue',
  restart: 'R to restart',
  cancel: 'Esc to cancel',
  exit: 'Ctrl+C to exit',
};

// Define order (earlier = appears first)
const COMMAND_ORDER: Command[] = ['navigate', 'select', 'enter', 'restart', 'cancel', 'exit'];

// Compose prompts
export function prompt(commands: Command[]): string {
  const sorted = commands.sort((a, b) =>
    COMMAND_ORDER.indexOf(a) - COMMAND_ORDER.indexOf(b)
  );
  const parts = sorted.map(cmd => COMMAND_TEXT[cmd]);
  const text = parts.join(', ');
  return text.startsWith('Use') ? text : `Press ${text}`;
}

// Usage in views
<Text dimColor>{prompt(['enter', 'cancel'])}</Text>
// => "Press Enter to continue, Esc to cancel"

<Text dimColor>{prompt(['navigate', 'select'])}</Text>
// => "Use ↑/↓ to navigate, Enter to select"
```

### 6. Clean Status Lists

**Pattern:** Show ALL steps upfront with status indicators, not streaming logs.

**Why:**
- ✅ User sees full picture before starting
- ✅ Live updates as each step completes
- ✅ Resumable - shows where you left off
- ✅ Clean UI - no console log noise

**Implementation:**
```typescript
const bootstrapCount = [
  progress.selectTeam,
  progress.storeTeamIdSecret,
  progress.storeTeamNameSecret,
  progress.promptedForGithub,
  progress.storeVercelToken,
  progress.createInfisicalConnection,
].filter(Boolean).length;

const progressItems = [
  { label: `Bootstrap ready (${bootstrapCount}/6)`, completed: bootstrapCount === 6 },
  { label: 'Web project created', completed: progress.createWebProject },
  { label: 'Web production sync configured', completed: progress.createWebInfisicalSyncProd },
  // ... etc
];

// Determine current step
const currentStepIndex = running ? progressItems.findIndex(item => !item.completed) : -1;

// Render all steps
{progressItems.map((item, i) => {
  const isCompleted = item.completed;
  const isInProgress = running && i === currentStepIndex;
  const isPending = !isCompleted && !isInProgress;

  return (
    <Box key={i}>
      {isCompleted && <Text color="green">✓ {item.label}</Text>}
      {isInProgress && <Text color="cyan"><Spinner type="dots" /> {item.label}</Text>}
      {isPending && <Text dimColor>− {item.label}</Text>}
    </Box>
  );
})}
```

**Output:**
```
✓ Bootstrap ready (6/6)
✓ Web project created
⠹ Web production sync configured
− Admin project created
− Superadmin project created
```

### 7. Suppress Console Logs in Tasks

**Pattern:** No `console.log` in task functions. All output via TUI views.

**Why:**
- Console writes to stdout
- Ink also writes to stdout
- They conflict and cause rendering issues
- TUI shows progress via status list (see pattern #6)

**Implementation:**
```typescript
// In task files (infisicalSetup.ts, etc.)
// Suppressed for TUI: console.log('Step completed');
markComplete('infisical', 'selectOrg');
await onStepComplete?.(); // View updates via config sync
```

### 8. Always Fetch from Source, Never Trust Props

**Pattern:** When resuming steps, always fetch secrets/config from their source (Infisical/config file), never rely on variables passed between steps.

**Why:**
- ✅ Handles resume scenarios (step already complete, but variable is undefined)
- ✅ Prevents "already exists" errors when recreating resources
- ✅ Single source of truth (Infisical for secrets, config file for metadata)
- ✅ More reliable than passing props through the execution chain

**Implementation:**
```typescript
// ❌ Bad: Rely on password object from previous step
if (!(await isComplete('planetscale', 'initProdMigrationTable'))) {
  const prodConnectionString = productionPassword.connection_strings.general; // undefined if resuming!
  await initPrismaMigrationTable(prodConnectionString);
}

// ✅ Good: Fetch from Infisical (where step 8 stored it)
if (!(await isComplete('planetscale', 'initProdMigrationTable'))) {
  const prodConnectionString = await fetchSecretOrThrow('DATABASE_URL', {
    projectId: infisicalProjectId,
    environment: 'prod',
    path: '/api',
  });
  await initPrismaMigrationTable(prodConnectionString);
}

// ✅ Good: Re-read from config (don't trust local variables)
if (!(await isComplete('planetscale', 'configureDB'))) {
  const latestConfig = await fetchProjectConfig();
  const orgName = latestConfig.planetscale.organization;
  const dbName = latestConfig.planetscale.database;
  await ensurePlanetScaleDatabase(planetscale, { organization: orgName, name: dbName, ... });
}
```

**Rule of thumb:**
- Secrets → Always fetch from Infisical with `fetchSecretOrThrow()`
- Config metadata → Always re-read from config with `fetchProjectConfig()`
- Never pass connection strings, passwords, or API keys between steps

### 9. Retry Logic for Async Initialization

**Pattern:** Wait for a provider to finish provisioning with the machinery that already does it, in this order:

1. **The infra service waits for you.** PlanetScale's `renamePlanetScaleBranch`, `ensurePlanetScaleBranch` and `createPlanetScaleRoleWhenBranchReady` read the branch until it is `ready` (every 3 s, for 5 min) before they write. A wait that runs out is `ApiError('provider_temporarily_unavailable')` with `providerStatus` 408.
2. **api-client's `retry` option** for an idempotent operation that answers "not yet": `{ attempts, retryOn, delayMs }` in the call's options. Railway bucket credentials (`bucketCredentials.read`) answer `provider_temporarily_unavailable` until Railway has made them:

```typescript
await railwayOperations['bucketCredentials.read'](
  railwayClient,
  { bucketId, environmentId, projectId },
  {
    retry: {
      attempts: 60,
      retryOn: (error) => error.code === 'provider_temporarily_unavailable',
      delayMs: () => 5000,
    },
  },
);
```

   `retry` never repeats a non-idempotent operation (a create), so a create is never sent twice.
3. **`retryWithTimeout` (`init/utils/retry.ts`)** only around the Railway CLI calls that remain (`railway add -d redis|postgres`), whose failures are CLI output, not `ApiError`s. `fetchRailwayVariableWhenSet` polls `railway variables list` until a variable is set.

Branch on `ApiError.code`, never on message text: `provider_temporarily_unavailable`, `provider_rate_limited`, `vercel_custom_environment_limit`, `github_not_installed`, `github_login_connection_required`, `conflict`. The full table is in `@inixiative/infra`'s verbs doc.

**What NOT to retry:** authentication (`provider_authentication_expired`, `provider_access_denied`), refusals (`invalid_request`, `provider_failed` with a 4xx), `provider_not_found`, `conflict`.

### 10. Async Exec for Smooth Animations

**⚠️ CRITICAL:** Always use async `exec` with `promisify`, never `execSync`. Synchronous calls block the event loop and freeze spinner animations.

**Pattern:** Convert all CLI calls to async using promisify wrapper.

**Why:**
- ✅ Spinner animations continue during CLI calls
- ✅ Non-blocking - UI remains responsive
- ✅ Better UX - no freezing or lag
- ❌ execSync blocks Node event loop and pauses React rendering

**Implementation:**
```typescript
// At top of file - setup once
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

// ❌ Bad: Blocks event loop, freezes spinners
export const listWorkspaces = async (): Promise<RailwayWorkspace[]> => {
  const { execSync } = await import('child_process');

  const output = execSync('railway whoami --json', {
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();

  return JSON.parse(output).workspaces || [];
};

// ✅ Good: Async, animations continue smoothly
export const listWorkspaces = async (): Promise<RailwayWorkspace[]> => {
  const { stdout } = await execAsync('railway whoami --json', {
    encoding: 'utf-8'
  });

  return JSON.parse(stdout.trim()).workspaces || [];
};
```

**Key differences:**
- `execSync` returns `string` directly, `execAsync` returns `{ stdout, stderr }`
- Remove `stdio: ['pipe', 'pipe', 'pipe']` - not needed with promisify
- Use `stdout.trim()` instead of `.trim()` on the result
- Always `await` the async call

**The CLI calls that remain** (§11 says why each one has no API operation yet) live in `init/utils/railwayCli/` and run through `execFileAsync`, which passes arguments without a shell:

```typescript
await execFileAsync('railway', ['whoami', '--json'], { encoding: 'utf-8' });
await execFileAsync('railway', ['add', '-d', 'redis', '--json'], railwayCliOptions(projectId));
```

**Rule:** If you see `execSync` anywhere in `init/`, it's a bug. Convert to async immediately.

**Rule:** A secret never goes in a command's arguments, where a process listing and a failed command's message both show it. Hand it on stdin with `execFileWithInput` (`init/utils/exec.ts`), pass a connection string through `env`, and send provider requests through `@inixiative/infra` rather than `curl`.

### 11. Provider Calls Go Through `@inixiative/infra`

**Pattern:** `init/` owns no provider API code. Every call to Infisical, Railway, Vercel, PlanetScale, Cloudflare or Resend is an `@inixiative/infra` operation, `<provider>Operations['<key>'](client, input, options?)`, or one of its services (`ensureInfisicalProject`, `ensureInfisicalRailwaySync`, `ensureVercelProject`, `ensurePlanetScaleDatabase`, `ensureRailwayService`, `connectRailwayServiceToGitHub`, …). A failure is an `ApiError` from `@inixiative/api-client`.

**Why:**
- ✅ One implementation per provider call, shared with Kingdom and Chorus (`R-2026-11-29-02`)
- ✅ Typed errors with stable codes instead of parsing CLI output or message text
- ✅ `send` is one seam for recording (VCR), so every provider is replayable in tests

**Clients** live in `init/api/`, one file each:

| Client | Credential |
|---|---|
| `infisicalClient` | `fetchInfisicalCliToken` (a logged-in `infisical` CLI) |
| `railwayClient` | `fetchRailwayUserToken`: `RAILWAY_USER_TOKEN` in Infisical root, else the `railway login` token in `~/.railway/config.json` (stored on first read) |
| `vercelClient` | `vercelCliToken` (`fetchVercelCliToken`, a logged-in `vercel` CLI) |
| `planetscaleCliClient` | `fetchPlanetScaleCliToken` (a logged-in `pscale` CLI): organizations and regions before a service token exists |
| `makePlanetScaleServiceClient(infisicalProjectId)` | the `PLANETSCALE_TOKEN_ID` / `PLANETSCALE_TOKEN` service token in Infisical root |
| `makeCloudflareClient(apiToken)`, `makeResendClient(apiKey)` | the token the user pasted |

Each recorded client is `makeBearerClient({ baseUrl, token: recordedToken(recorder, source), send: recordedSend(recorder) })` (§17). Secrets go through `fetchSecretOrThrow` and `setSecretAsync` (`init/api/`), which are Infisical's `secrets.read` and `secrets.set`.

**CLI use that remains**, each because infra 0.3.1 has no operation for it:

| Call | Why it is still the CLI |
|---|---|
| `railway whoami --json` (`fetchRailwayWorkspacesWithCli`) | `workspaces.list` reads `apiToken.workspaces`, which refuses a `railway login` token (`Not Authorized`) |
| `railway environment new staging --duplicate <prod>` | no `environments.create` |
| `railway environment delete production` | no `environments.delete` (only a project made by an older init has one; new projects are created with `defaultEnvironmentName: 'prod'`) |
| `railway environment link` + `railway add -d redis\|postgres` | no operation deploys Railway's database templates |
| `railway variables list --json` | `variables.read` answers unrendered values (`${{REDIS_PASSWORD}}`), not the URLs to store |
| `infisical secrets --plain` (Cloudflare Pages env sync) | no `secrets.list` |
| `gh api /orgs/<org>/installations` (`init/api/github.ts`) | GitHub operations wait on FEAT-034 |
| `checkPrerequisites.ts` | local login and install checks |

### 12. Token Input Flow with Proper State Management

**Pattern:** When prompting for tokens/credentials, manage loading states carefully to prevent UI jumps or blank screens.

**Why:**
- ✅ Smooth transitions between input → storage → next step
- ✅ Immediate visual feedback during async operations
- ✅ No unexpected view changes or blank screens
- ❌ Common bug: setting running state at wrong time causes blank screen

**Implementation:** the storing state is a `useAsyncAction()` (`init/components/useAsyncAction.ts`): `run(label, fn)` sets `running` and `actionLabel` while `fn` runs, and returns the error message (or `null`) instead of throwing. From `init/views/RailwaySetupView.tsx`:
```typescript
const tokenAction = useAsyncAction();

const handleTokenSubmit = async () => {
  if (!config || !workspaceToken.trim()) return;

  const actionError = await tokenAction.run('Storing token and continuing setup...', async () => {
    await setSecretAsync(config.infisical.projectId, 'root', 'RAILWAY_WORKSPACE_TOKEN', workspaceToken.trim());

    // Determine next step
    const existingWorkspace = config.railway?.workspaceId;
    if (existingWorkspace) {
      setRunning(true);
      setViewState('status');
      await runSetup(existingWorkspace);
    } else if (workspaces?.length === 1) {
      setRunning(true);
      setViewState('status');
      await runSetup(workspaces[0].id!);
    } else {
      setRunning(false);  // ⚠️ CRITICAL: Must set false for selector
      setViewState('workspace-select');
    }
  });

  if (actionError) {
    setRunning(false);
    setViewState('status');
    await setError('railway', actionError);
  }
};
```

**Key rules:**
1. **Set loading states BEFORE changing viewState**
   - ✅ `tokenAction.run(...)` → spinner in the current view while the token is stored
   - ✅ `setRunning(true)` → show spinner in status view
   - ❌ Never switch views without setting appropriate loading state first

2. **One loading state per transition**
   - ✅ `run` clears `running` when its action settles; the next state (`setRunning` or `setViewState`) is set inside it
   - ❌ Don't leave multiple loading states active simultaneously

3. **Always set running=false before showing selectors**
   - ✅ `setRunning(false)` + `setViewState('workspace-select')`
   - ❌ Leaving `running=true` will show loading spinner in selector

**Visual feedback in token input:**
```typescript
{tokenAction.running ? (
  <ActionSpinner label={tokenAction.actionLabel} />
) : (
  <>
    <Box marginTop={1}>
      <Text>Token: </Text>
      <TextInput value={workspaceToken} onChange={setWorkspaceToken} onSubmit={handleTokenSubmit} mask="*" />
    </Box>
    <Box marginTop={1}>
      <Text dimColor>{prompt(['enter', 'cancel'])}</Text>
    </Box>
  </>
)}
```

A flow that collects several tokens and only stores them uses `TokenInputView` (`init/components/TokenInputView.tsx`), which walks the fields, saves each to Infisical and shows the spinner itself.

### 13. Atomic Progress Flags + Idempotent API Calls

**Pattern:** Persist one progress flag per externally verifiable action, and make the underlying setup call idempotent whenever the provider API allows it.

**Why:**
- ✅ Setup can be re-run without errors
- ✅ Handles interrupted setup gracefully
- ✅ Resume from any point without manual cleanup
- ✅ Better UX - no "already exists" errors
- ✅ Prevents half-complete bundled steps from breaking resume

**Rules:**
- ✅ One progress flag = one provider fact (`storeProdRedisUrl`, `createInfisicalConnection`, `initProdMigrationTable`)
- ✅ The view layer must reflect the underlying config — don't create visual groupings that don't correspond to persisted state
- ✅ If a step can partially succeed, split it before marking progress
- ❌ Don't store umbrella flags like "create passwords" or "configure everything" when they hide multiple remote writes

**Implementation:** reach for the infra `ensure*` service, which lists and creates only what is missing:

```typescript
// ❌ Bad: a create on every run fails the second time
await infisicalOperations['railwayConnections.create'](infisicalClient, input);

// ✅ Good: finds the connection by name, creates it only when missing
const connection = await ensureInfisicalRailwayConnection(infisicalClient, {
  projectId: infisicalProjectId,
  name: `${projectName}-railway`,
  method: 'team-token',
  apiToken: railwayWorkspaceToken,
});
```

**Railway and Vercel syncs never delete.** `ensureInfisicalRailwaySync` and `ensureInfisicalVercelSync` create a sync with `syncOptions.disableSecretDeletion: true` and accept an existing one only when it has it (`ApiError('conflict')` otherwise; a Vercel sync whose branch drifted is replaced). Infisical's default removes destination variables the source doesn't hold, so one set only on the destination, an encryption key included, is lost on the next successful sync. The cost: removing a secret from Infisical does not remove it from the destination. The check runs only while a sync's setup step is incomplete; turn the option on by hand for a project already set up.

**When to make operations idempotent:**
- ✅ Resource creation (projects, services, connections, syncs)
- ✅ Configuration updates (can be reapplied safely)
- ✅ Secret storage (overwriting is fine)
- ❌ Destructive operations (deletes, renames) - use progress flags instead

**Alternative pattern - check before create:**
```typescript
const project =
  (await fetchRailwayProjectByName(railwayClient, { workspaceId, name })) ??
  (await railwayOperations['projects.create'](railwayClient, { workspaceId, name }));
```

**Choose approach based on API:** the infra `ensure*` services check then create. When none fits, compose the operations the same way in the task (`fetchRailwayProjectByName(...) ?? railwayOperations['projects.create'](...)`) rather than catching a create's error.

### 14. OrgSelector Always Requires onCancel

**Pattern:** OrgSelector component always requires `onCancel` prop (not optional).

**Why:**
- ✅ Consistent UX - all selection views are cancellable
- ✅ Prevents user getting stuck in selection screen
- ✅ Matches pattern with other input components

**Implementation:**
```typescript
// Component definition
type OrgSelectorProps = {
  organizations: Organization[];
  serviceName: string;
  onSelect: (orgId: string) => void;
  onCancel: () => void;  // Required, not optional!
};

// Usage in all views
<OrgSelector
  organizations={workspaces}
  serviceName="Railway"
  onSelect={handleWorkspaceSelect}
  onCancel={onCancel}  // Always provide
/>
```

**Don't make it optional:**
```typescript
// ❌ Bad
onCancel?: () => void;

// ✅ Good
onCancel: () => void;
```

### 15. Interactive User Prompts for Required Input

**Pattern:** When setup requires user-provided values (tokens, credentials, etc.), prompt interactively using TextInput instead of failing with error messages.

**Why:**
- ✅ Guides users through complete setup without external steps
- ✅ Prevents setup from failing partway through
- ✅ Collects and stores required values in one flow
- ✅ Better UX than error → manual action → retry

**When to use:**
- API tokens that can't be auto-generated
- Credentials that must be created manually in external services
- Configuration values that require user decision

**Implementation:**
```typescript
// 1. Add viewState for input screen
type ViewState = 'status' | 'workspace-select' | 'token-input' | 'running';

// 2. Add state for input value
const [workspaceToken, setWorkspaceToken] = useState('');

// 3. Check if required value exists before running setup
const runSetup = async (workspaceId: string) => {
  // Check if token exists in Infisical
  let hasToken = false;
  try {
    const token = await fetchSecretOrThrow('RAILWAY_WORKSPACE_TOKEN', {
      projectId: infisicalProjectId,
      environment: 'root',
    });
    hasToken = !!token;
  } catch (error) {
    hasToken = false;
  }

  // If missing, show input view instead of proceeding
  if (!hasToken) {
    setViewState('token-input');
    return;
  }

  // Token exists, proceed with setup
  setRunning(true);
  await setupTask(workspaceId, syncConfig);
};

// 4. Render input view with instructions
if (viewState === 'token-input') {
  return (
    <Box flexDirection="column" padding={1}>
      <Text bold>Railway Workspace Token Required</Text>

      <Box marginTop={1}>
        <Text>Create a workspace token at: <Text color="cyan">https://railway.com/account/tokens</Text></Text>
      </Box>

      <Box marginTop={1}>
        <Text>Paste the token below:</Text>
      </Box>

      <Box marginTop={1}>
        <Text>Token: </Text>
        <TextInput
          value={workspaceToken}
          onChange={setWorkspaceToken}
          onSubmit={handleTokenSubmit}
          mask="*"  // Hide sensitive input
        />
      </Box>

      <Box marginTop={1}>
        <Text dimColor>{prompt(['enter', 'cancel'])}</Text>
      </Box>
    </Box>
  );
}

// 5. Handle submission - store value and continue
const handleTokenSubmit = async () => {
  if (!workspaceToken.trim()) return;

  // Store in Infisical
  await setSecretAsync(infisicalProjectId, 'root', 'RAILWAY_WORKSPACE_TOKEN', workspaceToken.trim());

  // Continue with setup
  await runSetup(workspaceId);
};

// 6. Handle escape to cancel
useInput((input, key) => {
  if (viewState === 'token-input' && key.escape) {
    onCancel();
  }
});
```

**Key points:**
- Check for required values BEFORE starting automated steps
- Show clear instructions including external URLs
- Use `mask="*"` for sensitive inputs (tokens, passwords)
- Store collected values in Infisical for future runs
- Allow Escape to cancel during input
- Task function assumes value exists (view ensures it does)

**Example flow:**
1. User starts Railway setup
2. View checks if RAILWAY_WORKSPACE_TOKEN exists
3. Not found → show token input screen with instructions
4. User creates token at railway.com/account/tokens
5. User pastes token and presses Enter
6. View stores token in Infisical
7. View continues with automated setup
8. Future runs skip input (token already exists)

### 16. State Management Standards

**Pattern:** Consistent naming and separation of concerns for state variables across all setup views.

**Why:**
- ✅ Predictable code - same patterns everywhere
- ✅ Clear separation between UI navigation and business logic
- ✅ Easier debugging and maintenance
- ✅ No confusion between execution state and view state

**Implementation:**

#### ViewState - UI Navigation Only

**Always use:**
- **Variable name**: `viewState` (never `state`)
- **Type name**: `ViewState`
- **Values**: UI screen names only

```typescript
type ViewState = 'status' | 'org-select' | 'token-input' | 'region-select';
const [viewState, setViewState] = useState<ViewState>('status');
```

**Rules:**
- ❌ Never include execution states like `'running'`, `'executing'`, `'loading'` in ViewState
- ❌ Never use generic name `state` instead of `viewState`
- ✅ Only include screen/modal names that represent what the user sees

#### SetupState - Business Logic State

**Always use:**
- **Variable name**: `setupState` (derived, never stored)
- **Type name**: `SetupState`
- **Values**: `'new' | 'stale' | 'incomplete' | 'complete'`
- **Derived via**: `useMemo` from config

```typescript
type SetupState = 'new' | 'stale' | 'incomplete' | 'complete';

const setupState = useMemo(
  () => config ? detectSetupState(config) : 'new',
  [config]
);
```

**Rules:**
- ✅ Always derive from config using `useMemo` (never `useState`)
- ✅ Compute in `detectSetupState()` helper function
- ❌ Never store in state (always computed from config)

#### Boolean Flags - Execution State

**Naming conventions:**
- **`running`**: Main setup task is executing
- **`loading<Entity>`**: Specific entity is loading (e.g., `loadingOrgs`, `loadingWorkspaces`, `loadingRegions`)
- **`<action>Action`**: One async operation in progress, a `useAsyncAction()` (e.g., `tokenAction`, `confirmAction`): read `running`, `actionLabel`, `error`

```typescript
const [running, setRunning] = useState(false);           // Setup is running
const [loadingOrgs, setLoadingOrgs] = useState(true);    // Fetching organizations
const [loadingRegions, setLoadingRegions] = useState(false); // Fetching regions
```

**Rules:**
- ✅ Use `running` for main setup execution
- ✅ Use `loading<Entity>` pattern for data fetching
- ✅ Use `useAsyncAction()` for specific async operations (store a token, confirm a prompt)
- ❌ Never duplicate execution state (e.g., don't have `running` boolean AND `'running'` ViewState)

#### Complete Example

```typescript
// ✅ Good - Follows all standards
type ViewState = 'status' | 'org-select' | 'region-select' | 'token-input';
type SetupState = 'new' | 'stale' | 'incomplete' | 'complete';

const [viewState, setViewState] = useState<ViewState>('status');
const [running, setRunning] = useState(false);
const [loadingOrgs, setLoadingOrgs] = useState(true);

const setupState = useMemo(
  () => config ? detectSetupState(config) : 'new',
  [config]
);
```

```typescript
// ❌ Bad - Multiple issues
type ViewState = 'loading' | 'prompt-name' | 'executing' | 'running' | 'complete'; // Execution states in ViewState
const [state, setState] = useState<ViewState>('loading'); // Generic name
const [running, setRunning] = useState(false); // Duplicates 'running' ViewState
```

#### Animation/Loading State Pattern

**Always set loading state BEFORE async operations:**

```typescript
// ✅ Good - Immediate visual feedback
const handleAction = async () => {
  setRunning(true);        // Show spinner immediately
  setViewState('status');  // Switch to status view
  await runSetup();        // Then run async work
};
```

```typescript
// ❌ Bad - Blank screen during async work
const handleAction = async () => {
  await updateConfigField('org', orgName);  // User sees nothing
  await clearAllProgress();                 // Still nothing
  setRunning(true);                         // Finally shows spinner
  await runSetup();
};
```

**Rules:**
- ✅ Set `running` and `viewState` BEFORE any async operations
- ✅ Add optional 10ms delay in `onStepComplete` callbacks if animations don't show
- ❌ Never use IIFE pattern `(async () => { ... })()` - make handler async instead
- ❌ Never use `setTimeout` before showing loading state

### 17. Bun-Native Resume Tests with VCR Fixtures

**Pattern:** Provider task tests use `bun:test`, `mock.module(...)`, and `@inixiative/vcr` (`createVcrRecorder`, see [TESTING.md](TESTING.md#vcr-external-services)). The seam is api-client's `send`: each recorded client (`infisicalClient`, `railwayClient`, `vercelClient`, the PlanetScale clients) is built with `send: recordedSend(<provider>Recorder)`, which under `NODE_ENV=test` is `createVcrFetch(recorder, 'http')` and otherwise `fetch`. `recordedToken(recorder, source)` answers a placeholder while the recorder replays, so no CLI login is read in a replayed test.

Every request a client sends takes the next cassette from its recorder's one `http` queue, in call order. Name a cassette after the operation it answers: `infisicalRecorder.queue('http', 'secrets.read.masked')` replays `init/tests/fixtures/infisical/http.secrets.read.masked.json`, an HTTP response (`{ "status": 200, "body": { "secret": { "secretValue": "MASKED" } } }`; a Railway body is GraphQL's `{ "data": … }`). Reset with `clearQueues()` and check consumption with `isQueueEmpty()`. The remaining Railway CLI calls are stubbed with `createMockSystem().stubExec(...)`.

**Why:**
- ✅ Fast, deterministic task coverage without live provider calls
- ✅ Resume paths are easy to model by toggling progress flags in config
- ✅ Fixtures keep provider payloads readable and sanitized
- ✅ Matches the repo-wide move away from Vitest

**Current layout:**
```text
init/
├── tasks/tests/
│   ├── planetscaleResume.test.ts
│   ├── infisicalResume.test.ts
│   ├── railwayResume.test.ts
│   └── vercelBootstrapResume.test.ts
└── tests/
    ├── fixtures/              # One folder per recorder (github, infisical, planetscale, railway, vercel): http.<operation key>.<case>.json
    └── mocks/                 # config.mock.ts, system.mock.ts
```

**Testing guidance:**
- Unit test pure helpers directly
- Use task-level resume tests for provider workflows
- Record sanitized cassettes, then replay them by queueing them in call order
- Mock module boundaries, not internal implementation details

---

## Resource Naming

Railway resources are named **`{project}-{env}-{app}`**: project name from `project.config.ts`, then `prod` / `staging`, then the app. Always project → environment → app, so a dashboard filters by `{project}-*` and several projects share one workspace without collisions.

| Resource | Names | Source |
|----------|-------|--------|
| Railway services | `{project}-prod-api`, `{project}-prod-worker`, `{project}-prod-redis` (and `-staging-`) | `railwaySetup.ts` |
| Redis volumes | `{project}-prod-redis-data`, `{project}-staging-redis-data` | `railwaySetup.ts` |
| Railway Postgres | `{project}-prod-postgres`, volume `{project}-prod-postgres-data` (and `-staging-`) | `railwayPostgresSetup.ts` |
| Infisical → Railway syncs | `{project}-prod-api-service-sync`, `{project}-prod-worker-service-sync` (and `-staging-`) | `railwaySetup.ts` |
| Railway buckets | `{project}-prod-system`, `{project}-prod-user` (and `-staging-`) | `railwayBucketsSetup.ts` |
| Vercel projects | `{project}-web`, `{project}-admin` (no environment) | `vercelSetup.ts` |
| PlanetScale branches | `{project}-production-init`, `{project}-staging-init` | `planetscaleSetup.ts` |

Names are template literals over the config's project name in `init/tasks/*Setup.ts`; never hardcode one.

## File Structure

```text
init/
├── index.tsx                  # Entry point
├── app.tsx                    # Main app with ConfigProvider
├── views/                     # UI components
│   ├── Prerequisites.tsx      # CLI/session checks
│   ├── MainMenu.tsx          # Task selection menu
│   ├── ProjectConfigView.tsx # Project name/org setup
│   ├── InfisicalSetupView.tsx# Infisical setup (reference impl)
│   ├── LaunchView.tsx        # Launch preflight + confirmation
│   └── ...                   # Other task views
├── tasks/                     # Business logic
│   ├── projectConfig.ts      # Project rename logic
│   ├── launch.ts             # Launch preflight + launched flag update
│   ├── infisicalSetup.ts     # Infisical project, folders, imports, secrets
│   └── ...                   # Other task logic
├── utils/
│   ├── configState.tsx       # ⭐ Root config context
│   ├── fetchProjectConfig.ts   # Config reader (cache-busted)
│   ├── prompts.ts            # ⭐ Composable prompt system
│   ├── progressTracking.ts  # markComplete/isComplete helpers
│   ├── checkPrerequisites.ts# CLI/session check helpers
│   └── railwayCli/           # The Railway CLI calls infra has no operation for (§11)
├── api/                       # infra clients, recorders, secret helpers, init-side compositions
│   ├── infisicalClient.ts
│   ├── fetchSecretOrThrow.ts
│   └── ...
├── tasks/tests/               # Bun-native provider resume tests
├── tests/fixtures/            # Sanitized provider fixtures
├── tests/mocks/               # Shared config/system mocks
└── components/                # Reusable components
    └── OrgSelector.tsx
```

---

## Creating a New Task View

Follow the Infisical setup as reference implementation:

### 1. Create View Component

```typescript
// views/RenderSetupView.tsx
import { useConfig } from '../utils/configState';
import { prompt } from '../utils/prompts';

export const RenderSetupView: React.FC<Props> = ({ onComplete, onCancel }) => {
  const { config, syncConfig } = useConfig();
  const [running, setRunning] = useState(false);

  // Derive state from config (no flash)
  const setupState = useMemo(
    () => config ? detectSetupState(config) : 'new',
    [config]
  );

  // Handle escape key
  useInput((input, key) => {
    if (key.escape && !running) onCancel();
  });

  const runSetup = async () => {
    setRunning(true);
    await setupRender(syncConfig); // Pass syncConfig for live updates
    await syncConfig();
    setRunning(false);
    setTimeout(() => onComplete(), 2000);
  };

  // Show all steps with status
  const progressItems = getProgressDisplay(config);
  const currentStepIndex = running ? progressItems.findIndex(item => !item.completed) : -1;

  return (
    <Box flexDirection="column" padding={1}>
      <Text bold>Render Setup</Text>

      <Box flexDirection="column" marginTop={1}>
        {progressItems.map((item, i) => {
          const isCompleted = item.completed;
          const isInProgress = running && i === currentStepIndex;
          const isPending = !isCompleted && !isInProgress;

          return (
            <Box key={i}>
              {isCompleted && <Text color="green">✓ {item.label}</Text>}
              {isInProgress && <Text color="cyan"><Spinner /> {item.label}</Text>}
              {isPending && <Text dimColor>− {item.label}</Text>}
            </Box>
          );
        })}
      </Box>

      {!running && (
        <Box marginTop={1}>
          <Text dimColor>{prompt(['enter', 'cancel'])}</Text>
        </Box>
      )}
    </Box>
  );
};
```

### 2. Create Task Function

```typescript
// tasks/renderSetup.ts
export const setupRender = async (
  config: ProjectConfig,
  onStepComplete?: () => Promise<void>
): Promise<void> => {
  // IMPORTANT: Receive config as parameter from view (don't call fetchProjectConfig)
  // This ensures you're using the same config the view is showing
  const projectName = config.project.name;

  // Step 1
  // ... API calls ...
  markComplete('render', 'createService');
  await onStepComplete?.(); // Trigger UI update

  // Step 2
  // ... API calls ...
  markComplete('render', 'deployApp');
  await onStepComplete?.(); // Trigger UI update

  // ... etc
};
```

**Critical:** Always receive `config` as a parameter. Never call `fetchProjectConfig()` directly in task functions - this can cause config mismatches where the task sees different data than the UI.

### 3. Wire Up in App

```typescript
// app.tsx
import { RenderSetupView } from './views/RenderSetupView';

{currentTask === 'render' && (
  <RenderSetupView onComplete={handleTaskComplete} onCancel={handleTaskCancel} />
)}
```

---

## Key Takeaways

1. **Use Context for shared state** - No prop drilling, single source of truth
2. **Derive state with useMemo** - No flash/delay, always in sync
3. **Manual sync, not polling** - More efficient, instant updates
4. **Cache-bust imports** - Fresh config on every read
5. **Composable prompts** - Consistent ordering everywhere
6. **Show all steps upfront** - User sees full picture, not streaming logs
7. **No console logs in tasks** - TUI handles all output
8. **Always fetch from source** - Infisical for secrets, config for metadata
9. **Retry async operations** - Infra services wait; api-client `retry` for idempotent "not yet"
10. **Provider calls are infra operations** - No provider API code in `init/`

See `InfisicalSetupView.tsx` and `PlanetScaleSetupView.tsx` for complete reference implementations.
