# Building entitlements

An entitlement is a named grant on a holder: a member row, a token or an integration. It is stored as one row of the `Entitlement` table, its anchor as the row's source and its holder as the target ([DATABASE.md](../../../../docs/claude/DATABASE.md#entitlement)); the shape below is the entry that row reads back as. It holds the actions it names on a resource, from an anchor, and nothing else. What it lets the holder do beyond those names comes from the schema's action chains, so the chains have to be right for entitlements to work. The system around it (who holds what, full, owner kinds) is in [docs/claude/PERMISSIONS.md](../../../../docs/claude/PERMISSIONS.md).

The examples use one cast: user U1, organization O1, space S1 under O1, M1 U1's member row in O1, I1 an integration owned by M1, T a token.

## The shape

```ts
{
  resource: 'db:Integration',                                         // what it acts on
  anchor: { resource: 'db:Organization', id: O1, path: 'organization' }, // where it acts from
  where: { field: 'ownerModel', operator: 'equals', value: 'Organization' }, // optional narrowing
  actions: { manage: true },                                          // what it holds
}
```

- **`resource`** is the model the action is checked on. The action is always checked on that record, never asked of the anchor.
- **`anchor`** is the record the entitlement acts from. `path` names the relations from the entitled record up to the anchor, following the Prisma relation names (`'organization'`, `'space.organization'`, `'user'`). A record anchored at itself has no `path`. Only the anchor's id is fixed: a record that moves inside the anchor stays reached, one that moves out stops.
- **`where`** is a json-rules condition over the record that never holds on a missing value. `notEquals` and `notIn` take an `exists` on the same column beside them ([what a rule may exclude](../../../../docs/claude/PERMISSIONS.md#what-a-rule-may-exclude)); no other negation, `isEmpty`, `notExists`, `if`/`then`/`else`, array or aggregate rule. "No value" is `equals null` beside an `exists` on the row's key (`all: [id exists, spaceId equals null]`); a bare null check is refused. An action whose schema rule rests on an empty column is granted on the record the entry anchors at, never over many: name a value the records carry (a kind) for that. A single row is `where: { field: 'id', … }`, never an `id` beside the anchor.
- **`actions`** are booleans; a row stores the names of the ones held. Readers prune entries to the well-formed ones, and an entry another one already covers is dropped; the writer skips adding an entry a held row with no lens, or the same lens, already covers.

## The lens

A stored row may also carry a `lens` (`Entitlement.lens`, a json-rules lens narrowing). It is not part of the entry above and the library never reads it: the check decides what the grant reaches, and the lens shapes what the holder gets from what it reaches. It is one narrowing and one surface at once: it limits the records the holder sees (root `where` filters) and the shape they come back in (picks and omits, to drop sensitive keys). No lens means the resource's full surface.

**One grant holds one lens** (Aron, 2026-11-12). Two rows that are equal but for their lens (same holder, `resource`, anchor and path, `where` and `actions`) never coexist: writing one with a new lens replaces the held row, a soft delete of the old one plus a create, in the same write (the create is skipped when another held row with the new lens covers it). No lens and a lens are different lenses, so either replaces the other. Why: two lenses on one grant have no defined meaning; neither their union nor the broader one is right. A held row covers a new entry (and the new entry is skipped) when it has no lens or the same lens: no lens is the full surface, so it reaches whatever a lensed entry would.

**A lens is never copied down a delegation** (Aron, 2026-11-14). Lenses narrow monotonically: a delegate's row stores only its own narrowing, and what the delegate gets is its lens composed over every lens above it in the chain. Copying the lens above would be redundant at best, and a stale copy when the one above changes. Nothing in template reads `Entitlement.lens` yet; the reader that does must compose up the chain, or a delegate escapes the narrowing above it, since the grant check never reads the lens.

## Writing one

Choose, in order:

1. **The resource and the action.** What should the holder do, to what? "Administer O1's own integrations" is `manage` on `db:Integration`.
2. **The anchor and the path.** Where does it act from? O1, reached from an integration by `organization`. A polymorphic step reaches every kind that carries its keys: from an integration, `organization` reaches O1's own integrations, its spaces', its members' and its space members'.
3. **The `where`, to narrow.** `ownerModel equals Organization` keeps only O1's own. Only a literal leaf on the kind field, at the root or directly under a root `all`, narrows what the grant check judges; anything else narrows at read time only.

Examples:

```ts
// T on M1 acts as M1: operate on M1 itself (self anchor, no path)
{ resource: 'db:OrganizationUser', anchor: { resource: 'db:OrganizationUser', id: M1 }, actions: { operate: true } }

// M1 manages S1
{ resource: 'db:Space', anchor: { resource: 'db:Space', id: S1 }, actions: { manage: true } }

// O1's own integrations, managed
{
  resource: 'db:Integration',
  anchor: { resource: 'db:Organization', id: O1, path: 'organization' },
  where: { field: 'ownerModel', operator: 'equals', value: 'Organization' },
  actions: { manage: true },
}

// the member self-grant on M1: written by the memberSelfGrant hook, never by hand
{ resource: 'db:OrganizationUser', anchor: { resource: 'db:OrganizationUser', id: M1 }, actions: { operate: true } }
```

## Who backs it

Every entitlement is installed with an owner, and holds an action on a record only while that owner, walked through the normal schema from that very record, still allows the action. That is what keeps an entitlement inside its grantor's tenant, live:

- on a token or an integration, the owner is the delegate's owner table;
- on a member row, the owner is the tenant's owner grant (`own` on O1 for M1);
- the member self-grant alone is backed by the member's user, and only the exact entry for that row: `operate` on M1 is `manage` on U1, which only U1's own table takes.

## Granting one

Entitlements are read on their holder (`targetEntitlements`, the rows as stored) and change only through its sub-resource: `POST …/:id/entitlements` with an array of rows grants them, `DELETE …/:id/entitlements` with an array of row ids removes them, both through the one writer (`changeEntitlements`). Each row becomes the library's entry at this boundary (`toEntitlementEntry`, `packages/permissions/src/entitlementRows.ts`). Every added entry is one check (a removed row gets none): `pseudoRecordsOfEntitlement` builds a pseudo record per kind the entry reaches, and `canGrantEntitlement` asks, on each, whether the writer's role table takes every action (counting, like a role on its record, an entitlement the writer holds with no `where` and no lens on a row above the granted one: [granting below a held row](../../../../docs/claude/PERMISSIONS.md#granting-below-a-held-row)), or else whether the entry is a copy of one entitlement the writer holds, with actions lowered through the chain and its `where` copied or narrowed. Narrowed has one form: the entry's `where` is an `all` holding every conjunct of the held `where` plus more (held `C`, granted `all: [A, B, C]`; held `all: [C1, C2]`, granted `all: [A, C1, C2]`). Anything else is refused. Held entitlements never combine. A person-only action (`create` on a token, `delegateFull`) is never grantable: the grant check runs with no actor.

## The standard chain

Roles hand out the four standard actions: `read`, `operate`, `manage`, `own`. On every resource that defines them, each one is implied by the next one up on the same resource, so holding `own` is holding everything below it there, by table or by entitlement. Build them with `chainedStandardActions` (`rebacSchemaRules.ts`); `ownerActions` already does.

```ts
chainedStandardActions({ own, manage, operate, read })
// own:     own
// manage:  { any: ['own', manage] }
// operate: { any: ['manage', operate] }
// read:    { any: ['operate', read] }
```

A rule that only walks to the owner for the same action (`{ rel: 'organization', action: 'operate' }` alone) is not a chain: an entitlement holding `own` on the record is never asked for `operate`.

## What the chain is used for

- **Reading.** An entitlement answers every action its held action implies through the chain, while whoever backs it can still do that action: a `manage` entitlement whose backer is down to `read` still reads. Every side of a cross-tenant chain is asked the same action.
- **Lowering.** Whoever holds an entitlement can pass on a copy with lower actions: each granted action must reach a held one through the chain.
- **Capping.** A delegate holds its owner's role entries capped at its own role (`capAtRole`), never its owner's entitlements: those it holds only when given them, or when it is `full`.
- **Copying.** An exact copy, or a copy whose `where` is `all` of the held `where`'s conjuncts and more, is checked against what the holder holds through the same chain. The lens is never part of the copy ([the lens](#the-lens)).

## Models that are not standard

Not every model has all four, and not every model chains all of them. Each is declared in `notStandard` in `standardActionsChain.test.ts` with the exact links it misses; any undeclared gap fails that test.

- **Member rows** (`db:OrganizationUser`, `db:SpaceUser`): `operate` is being the member and `manage`/`own` administer the row, so `manage` and `own` do not imply `operate`. An entitlement holding `manage` on M1 does not act as M1.
- **Integrations** and **projects** have no `own`. `read`, `operate` and `manage` chain; who holds them depends on the record's owner kind.
- **Contacts** (`db:Contact`): `manage` also requires the contact's `source`, so it does not chain past `manage`.

## Non-standard actions

`create`, `delete`, `leave`, `delegateFull`, `send`, `resolve`, `user.redact` and the like are not part of the chain. They delegate only where their rule says so (`delete: { any: ['manage', …] }`). To give one to a holder, grant it explicitly.

## Lenses across paths

A holder admitted along several paths gets the union of what each path's lens shows (Aron, 2026-11-14). Two things make that union well defined; the full statement is in [PERMISSIONS.md](../../../../docs/claude/PERMISSIONS.md#lenses-keep-id-paths-merge-by-id).

- **A stored lens never removes `id`.** Every `Entitlement` create, whoever writes it, is refused (422) when its lens is not a valid narrowing or hides `id` at any visit, or in any `mapDefaults` model, of a model that has one (the `entitlementLens` hook, over `lensPathsThatDropId` in `src/lens`). `id` is never added for the writer.
- **Projections merge by `id`.** `mergeProjections(sourceRows, [{ path, lens, rows }, …])` (`src/lens/mergeProjections.ts`) gives one object per `id`, every list merged by its items' `id` at every level and kept in source order, a shown relation beating a hidden `null`. `attribution` is the paths that admitted at least one object: noted as used, never charged. A path out of budget does not admit, so the caller leaves it out before projecting.

Why: a merge by position glues one row's fields onto another's `id`; with `id` always kept, projections from different grants line up object by object.
