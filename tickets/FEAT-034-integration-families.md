# FEAT-034: Integration families as a first-class model

**Status:** ✅ Built in template, except credentials (branch `feat/integration-families`, PR for Aron). Agreed 2026-11-26 ("integration family becomes first class model right?"; "sounds good make it so"); shape settled 2026-11-29 (R-2026-11-29-03, then R-2026-11-29-04: families are not singletons), which supersede this ticket's `Integration.integrationFamily` enum column and its one family per owner below.
**Repos:** `inixiative/integrations` (the catalog), `inixiative/template`, then Kingdom.
**Related:** FEAT-029 (settings pages and provider families), template#338 (setting trees).

## Why

A family is one consent and one credential shared by several products: Google for Drive and Gmail, GitHub for its user and organization apps, Atlassian for Jira and Confluence, inixiative for Chorus and Oracle. Kingdom models a family as an `Integration` row (provider `google`) with products pointing at it through `familyIntegrationId`. That shape keeps needing special cases:

- `renewFamilyCredential` refuses anything but `google`.
- The family's unique index applies only `where provider = 'google'`.
- The family "integration" has no operations of its own.
- Family rows need an `organizationId`, so a personal or space owner can't hold one, though Chorus is one per owner of any kind.

Template has no family model, so family-wide settings have nowhere to live; it belongs in template.

## Shape

```prisma
model IntegrationFamily {
  id        String    @id @default(dbgenerated("uuidv7()")) @db.VarChar(36)
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  deletedAt DateTime?

  family String // catalog family key: google, github, atlassian, inixiative

  ownerModel     IntegrationOwnerModel
  userId         String? @db.VarChar(36)
  organizationId String? @db.VarChar(36)
  spaceId        String? @db.VarChar(36)

  integrations Integration[]
  settings     Setting[]

  @@unique([ownerModel, organizationId, spaceId, userId, family], where: raw("\"deletedAt\" IS NULL"))
}

model Integration {
  // ...
  integrationFamilyId String?            @db.VarChar(36)
  integrationFamily   IntegrationFamily? @relation(fields: [integrationFamilyId], references: [id], onDelete: Restrict)
}
```

```ts
// @inixiative/integrations: families are their own catalog entries, with their own authMethods
export const integrationFamilies = [
  { key: 'google', authMethods: ['oauth2'], oauth: { … } },
  { key: 'github', authMethods: ['oauth2'], oauth: { … } },
  { key: 'atlassian', authMethods: ['oauth2'], oauth: { … } },
  { key: 'inixiative', authMethods: [] },
] as const;

// a product names its family, and lists the family as one of its auth methods
{ key: 'drive', integrationFamily: 'google', authMethods: ['integrationFamily'] }
{ key: 'githubUser', integrationFamily: 'github', authMethods: ['integrationFamily', 'bearer'] }
{ key: 'jira', integrationFamily: 'atlassian', authMethods: ['bearer', 'oauth2'] } // membership only until Atlassian consent is supported
{ key: 'slack', authMethods: ['bearer', 'oauth2'] }

// contracts.ts: authMethods is a superset of the stored credential's method
const authMethodSchema = z.enum([...credentialMethodSchema.options, 'integrationFamily']);
// refine: 'integrationFamily' in authMethods requires integrationFamily to be set
```

- **Owner:** any owner, under the same false polymorphism as `Integration`. The family's owner and its products' owner must match. The tenant-boundary hook checks that, as `projectIntegrationOwner` does for links.
- **One per owner per family.** Connecting a product finds or creates the owner's family first, which is the one-per-owner revive path (`createIntegration`, R-2026-11-24-03).
- **Lifecycle:** a family is a soft-delete parent of its products. Removing it removes them, and reviving it revives them.
- **Membership is a column on the product.** `Integration.integrationFamily` is an optional `IntegrationFamily` enum (`google`, `github`, `atlassian`, `inixiative`), mirrored from the catalog the way `Provider` is.
  - On create it defaults to the catalog's family for the provider: Jira gets `atlassian`, Slack gets null. A custom integration (no provider) may name a family, or none.
  - It can't change after create (immutable-fields registry, as `provider`). Settings stored under one family's branch would otherwise fall off the tree.
- **Settings: two records, two trees, no nesting** (Aron, 2026-11-26: "integration and integration family are different tables in the tree now, and the nesting should just go away").
  - `IntegrationFamily` joins `SettingResourceModel` with its own tree, for what the whole family shares (`atlassian.cloudId`, `inixiative.region`).
  - The Integration tree keeps only `provider:` branches.
  - No `integrationFamily:` kind: template#338 removed it.
- **Permissions:** `db:IntegrationFamily` follows `db:Integration`'s owner rules. Products reach their family upward (`IntegrationFamily → owner`), so a family's `manage` is its owner's.

## UI: the family has its own settings page

An integration's settings page links to its family's ("Family settings"). That page is a route of its own, `/settings/integrations/families/:id`, and isn't in the nav. It renders the `IntegrationFamily` record's tree with `SettingTreeView`, so each page shows one resource.

At the top of the family page, a strip shows every product of the family as an icon, so you can see what its settings touch:
- active products in colour, the rest greyed out;
- a small count badge on an icon when the owner has more than one of that product.

The other option was to show the family's settings at the top of each integration's page. That puts two resources on one page.

## Credentials: `authMethods` is the one gate, and the family is one of the methods

Aron, 2026-11-26: "I don't know why we would refuse direct credentials. We have several credential modes, probably, and each integration should support its list of credentials. Then you could add any credential from that list." Then: "the family might have auth methods, or integration might have auth methods… an 'inherit from family' auth method… that's totally valid"; "they are supersets. The credential is what you're actually using. The credential belongs to the integration, depending, right? If you auth through the family, you can use a family credential."

- **Auth methods vs. the credential.** `authMethods` (on a provider and on a family) lists the ways something can authenticate. A `Credential` is what a call actually uses, and its `method` is always a real one (`bearer`, `apiKey`, `oauth2`, `clientCredentials`). `integrationFamily` is an auth method and never a credential's method, so the auth-method enum is a superset of `credentialMethodSchema`.
- **The credential belongs to whatever you authenticated through.** A credential entered on a product hangs off the `Integration`. Connecting through the family puts the credential on the `IntegrationFamily` (Kingdom's `Credential` gets a polymorphic parent, `integration` or `integrationFamily`, with a dual id per R-2026-11-17-04). A product that lists `integrationFamily` may then use its family's credential.
- **Adding a credential.** Every method on the list can be added; nothing in front of the list refuses one. `bearer`, `apiKey` and `clientCredentials` are entered; `oauth2` goes through a consent flow (the product's own OAuth app, for example Jira's or Slack's); `integrationFamily` connects the family through the family's own `authMethods`.
- **Choosing at call time** (`eligibleCredential`): the product's own eligible credential first, then its family's if the product lists `integrationFamily`. The more specific one wins. A credential is checked against `acceptedCredentialMethods(provider)` (the provider's own methods plus its family's), never against `authMethods` directly: Drive's list is `['integrationFamily']`, but the call carries Google's `oauth2`.
- **Renewal follows the owner.** `refreshProviderCredential` takes `{ integrationFamily }` for a family credential and `{ provider }` for one entered on the integration. GitHub user OAuth now comes through the `github` family, so it renews as the family's.
- **The connect UI offers every listed method.** Drive shows "Connect with Google"; `githubUser` shows "Connect with GitHub" beside "Paste a token".
- **A custom integration** that names a family may list `integrationFamily` to use the family's auth.

No settings for this in the MVP (Aron, 2026-11-26: "For MVP, we do not need it"). If an owner later needs to turn a method off, a `connection` branch in the Integration tree could hold it (for example `connection.directCredentials`, boolean). These would be settings rather than columns because they change which credential is used, not which settings exist.

## Credentials (Kingdom)

- **One renewal path per family,** chosen from the family's catalog entry. It replaces the Google-only `renewFamilyCredential`.
- **A family with no auth methods is valid** (`inixiative`): it groups, shares settings, and turns its products off together.
- **Entitlements:** whatever is anchored at a Kingdom family `Integration` today moves to the `IntegrationFamily`, for example a Signet granting `operate`.

## Cut-over

- **Hard cut, no compatibility.** Kingdom's `familyIntegrationId` and the family `Integration` rows go. Prod is pre-users: reseed, or a one-off step that keeps the Google rows.
- `isFamilyManaged` and `familyManagedCredentialMessage` go, with every refusal that calls them (`integrationCreateCredential`, `credentialUpdate`, `credentialRevoke`, `integrationSchemas`, and the web filters in `AddIntegrationForm`, `IntegrationSetup`, `IntegrationMaintenance`, `integrationProviders`). `authMethods` is the gate.
- `credentialAccessWhere` and `eligibleCredential` read the product's credentials, then the family's when the product lists `integrationFamily`, in place of `familyIntegrationId`.
- Kingdom moves to integrations `^0.3.0` in this build, not before (RELEASE-QUEUE row): `authMethods.includes(...)` checks become `acceptedCredentialMethods` (`eligibleCredential`, `accessDescribe`, `credentialUpdate`, `integrationCreateCredential`, `IntegrationSetup` never offers `integrationFamily` as a pasted method); `claimRefreshToken`'s jira/confluence → `atlassian` map and `accessDescribe`'s `providerFamily` read `integrationFamily`; `.family` → `.integrationFamily` (`googleSchemas`, `renewCredential`); `familyProducts` → `providersInIntegrationFamily` (`GoogleSection`).
- Products are refused while their family is down. That replaces `familyIsLive`.

## After the MVP

- **Atlassian sign-in through the family** (Aron, 2026-11-27: "We should support. I don't think we need it for MVP."). Jira and Confluence share one OAuth app and site (`cloudId`), so a family fits as it does for Google. For the MVP, integrations 0.3.0 puts them in `atlassian` for grouping and shared settings only, with their own `bearer` and `oauth2`. Supporting it later takes an authorize URL in the package, the JSON code exchange, and reading the account from `accessible-resources`; then they list `integrationFamily`. Until then `isAccountSuppliedByHost` stays false for them, so a Jira with a pasted token keeps its typed account.

## Open

- **Chorus and Oracle under `inixiative`.** This means one consent flow for our own products. Kingdom hosts them, and the model capacity is the customer's own API key, so the family may hold no credential: it would be a grouping plus a shared off switch. Agreed in principle; confirm when the catalog entry lands.
- **Account supplied by host is decided per provider, but depends on the credential.** `githubUser` takes the family consent or a pasted bearer; with a pasted token the host supplies no account. Decide in the Kingdom build whether the account comes from the credential path.

## Existing primitives used

| Concern | Primitive |
|---|---|
| Owner columns | `PolymorphismRegistry.Integration` (`polymorphicAxis`, `polymorphicKeyColumns`), extended to `IntegrationFamily` |
| One per owner, revive | `createIntegration` (find the one row with `db.findForUpdate(..., { upserting: true })`, then update, revive or create) |
| Lifecycle | the soft-delete cascade (`apps/api/src/hooks/softDeleteCascade/`) |
| Owner match | the tenant-boundary hook pattern (`projectIntegrationOwner`) |
| Settings | `SETTING_TREES`, `settingResourceKindsOf` |
| Permissions | `db:Integration` rules in `packages/permissions/src/rebac/schema.ts` |
| Catalog | `@inixiative/integrations` 0.3.0 (integrations #4): `integrationFamilies`, `integrationFamilyDefinition`, `providersInIntegrationFamily`, `acceptedCredentialMethods`, `providerAuthenticatesThroughIntegrationFamily`, `refreshProviderCredential({ integrationFamily })`, `exchangeOauthCode({ integrationFamily })` |
| Which credentials an integration takes | `ProviderDefinition.authMethods`, already checked in `integrationCreateCredential` and `credentialUpdate`; extended with `integrationFamily` |
| Which credential a call uses | Kingdom `eligibleCredential` / `credentialAccessWhere` |

## As built in template (2026-11-29)

R-2026-11-29-03 and R-2026-11-29-04 win over the text above where they differ: **no `Integration.integrationFamily` column**, and **no one family per owner**. Membership is the optional foreign key `Integration.integrationFamilyId` alone. An owner may hold several families of one key (three GitHub organizations); a family is set up first, and a product joins it.

| Concern | Built with |
|---|---|
| Model | `packages/db/prisma/schema/integrationFamily.prisma`: `key` (Prisma enum `IntegrationFamilyKey`, mirrored from the catalog as `Provider` is; `packages/shared/src/integrations/integrationFamilyKey.test.ts` holds the mirror), `name` (unique among the owner's not-deleted families, the per-owner-model partial uniques `Integration.name` uses; 409 on a duplicate), the five owners, `integrations`, `settings`; several of one key per owner. Also an entitlement anchor, a rule-reference target and an audit subject, like `ProjectIntegration` |
| Owner columns | `PolymorphismRegistry.IntegrationFamily` (`packages/db/src/registries/falsePolymorphism.ts`), the same `fkMap` as `Integration`; owner columns immutable through `polymorphismImmutableFields` |
| Setting up | owner create and list routes, the `Integration` / `Project` owner-submodel pattern: `POST`/`GET /{me\|organization/:id\|organizationUser/:id\|space/:id\|spaceUser/:id}/integrationFamilies` (body `{ key, name }`; `validateSubmodelPermission('create' \| 'read')` over `db:IntegrationFamily`, `submodelOwnerWhere`); `PATCH /integrationFamily/:id` renames (`manage`). Automatic families (a grouping-only join, `DEFAULT_INTEGRATION_FAMILIES`) take the catalog family's name, ` 2`, ` 3`… when taken (`fetchFreeIntegrationFamilyName`; Integration has no name de-duplication to follow, so this is the smallest one) |
| Joining | `findOrCreateIntegrationFamilyToJoin` (`apps/api/src/modules/integrationFamily/services/`), called by `createIntegration` for a provider the catalog puts in a family, under `db.findForUpdate(..., { upserting: true })` on the owner's key: the owner's only family of that key; several → 422 "choose one with integrationFamilyId"; none → 422 "set up a … family first" when the product signs in through the family (`providerAuthenticatesThroughIntegrationFamily`: Drive, Gmail), else the family is created and joined (grouping-only: Jira, Confluence, `githubOrganization`, Chorus, Oracle). A named `integrationFamilyId` is used as given and checked by the hook |
| Default families | `DEFAULT_INTEGRATION_FAMILIES` (`packages/shared/src/integrations/defaultIntegrationFamilies.ts`, beside `INTEGRATION_ONE_PER`; empty in template) and the `defaultIntegrationFamilies` hook (`apps/api/src/hooks/defaultIntegrationFamilies/hook.ts`, after create on each of the five owner models, the `ownerRootArtifact` pattern): every new owner gets one family of each listed key; the cascade removes and revives them with the owner (addendum 2 to R-2026-11-29-04) |
| Custom integrations | may send `integrationFamilyId` (any family of their owner) |
| Owner and family match | `integrationFamilyMembership` hook (`apps/api/src/hooks/integrationFamilyMembership/hook.ts`, the `projectIntegrationOwner` pattern), on every create, a nested `integrationFamily: { connect }` included (`applyWriteDataOverPreviousRow` projects it; `extractRelationId`, moved to `apps/api/src/hooks/shared/` and shared with `validateProjectIntegrationOwner`, refuses a nested create): owner model and every `polymorphicKeyColumns` key equal, and a catalog provider only in the family the catalog names for it, else 422 |
| Membership immutable | `ImmutableFieldsOverrides.Integration.refuse` gains `integrationFamilyId`; `IntegrationFamily.key` refused too; `integrationUpdateBodySchema` omits it |
| Lifecycle | the soft-delete cascade, unchanged: the foreign key makes members children of the family (`childRelations`), so removing a family removes its members and reviving it revives, by the ordinary cascade, what was tombstoned with it. `onDelete: Restrict` stops a hard delete under live members. `createIntegration`'s one-per-project handling of a revived integration's links is as on main |
| Settings | `IntegrationFamily` in `SettingResourceModel`, `SETTING_RESOURCE_MODELS`, `SETTING_TREES` (an empty root, no nesting with the Integration tree) and `PolymorphismRegistry.Setting`; kinds `settingResourceKindsOf(model, { provider, key })`, so an app adds `key:atlassian` branches; `fetchSettingResourceKinds` reads the column |
| Permissions | `db:IntegrationFamily`: `integrationAdministering` without `delegateFull`, plus `integrationAccess` (`packages/permissions/src/rebac/schema.ts`) |
| Routes | the owner routes above; `GET`/`PATCH`/`DELETE /integrationFamily/:id` (the family alone: the page lists members through the owner's integrations route with `searchFields[integrationFamilyId]`, so each is read under `db:Integration`, and computes products from the catalog's `providersInIntegrationFamily`), `GET`/`PATCH /integrationFamily/:id/settings` (`readResourceSettings`, `upsertResourceSettings`) |
| Catalog | `@inixiative/integrations` `^0.3.0` in `apps/api`, `packages/shared` and `packages/ui`; Prisma `Provider` `github` → `githubUser` + `githubOrganization`. Template had none of the ticket's cut-over call sites (`.family`, `familyProducts`, `authMethods.includes`) |
| UI | Integrations → Families (`IntegrationFamiliesPage`, `settings/integrations/families/index.tsx`): the owner's families (the membership's beside the tenant's) and "Set up family" by key. `IntegrationFamilyPage` (`settings/integrations/families/$id.tsx`, a nav alias): the catalog's products as icons (connected in colour, a count past one), "Add product" per product into this family, the family's `SettingTreeView`. In web, admin and superadmin (`settings/integrations.tsx` moved to `settings/integrations/index.tsx`, the routes-with-children rule). On Integrations, connecting a family product joins the only family of its key, asks with a picker in `CreateIntegrationModal` when there are several, and links to Families when there is none; a "Family settings" button on each member's row. Queries: `integrationFamilyContextQueries`, `useOwnerIntegrationFamilies` |
| Tests | `apps/api/src/modules/integrationFamily/tests/integrationFamily.test.ts` (set up, several of a key, join one / choose among several / none for a sign-in product / created for a grouping-only product, membership, lifecycle, reads, settings), `apps/api/src/hooks/defaultIntegrationFamilies/hook.test.ts` (each owner model, cascade with the owner), `packages/ui/src/pages/IntegrationFamiliesPage.test.tsx`, `IntegrationFamilyPage.test.tsx`, family cases in `IntegrationsPage.test.tsx`; factory `createIntegrationFamily` |

### Not built in template, and why

- **Credentials (ruling items: polymorphic `Credential` parent, call-time choice, family credential create, "use the family's connection" setting, account supplied by host).** Template has no credential model: no `Credential` table, no stored integration secret, no `integrationCreateCredential`, no `acceptedCredentialMethods` call site (searched the Prisma schema, the encryption registry, every module, `FEATURES.md`, the docs, open PRs and branches). Kingdom's `Credential` (`packages/db/prisma/schema/credential.prisma`, with renewal leases, refresh tokens, access executions and field encryption) is the only one. Building it here would be a new data model, which needs Aron's yes on a specimen first, so it stops here. Two readings: port Kingdom's `Credential` into template (then the polymorphic parent `integration | integrationFamily` with a dual id lands here first), or keep credentials Kingdom's and do the polymorphic parent there in the backport. The "use the family's connection" setting has no reader without credentials, so it is not added.
- **Chorus and Oracle under `inixiative`:** nothing to build; template's `Provider` enum holds neither, and with no credential model there is no stored credential path to leave out.
- **A cascade-revived one-per-project link that collides.** R-2026-11-29-04's reading says such a revive fails rather than doubling. Template enforces one link per project in the create paths only (no unique), and the family cascade has no check, so reviving a family whose member's project linked another integration of a one-per-project provider since would leave two live links. Template registers no one-per-project provider, so nothing reaches it today; failing the revive needs a check in the revive path, which the build left out on instruction (no special revive hook).

### Kingdom backport (against `origin/main` c128f4482)

Hard cut, no compatibility (prod is pre-users).

1. **Schema.** Add `IntegrationFamily` as template has it (with its arms in `Entitlement`, `RuleReference`, `AuditLog`, `Setting`, the owners' back-relations). In `packages/db/prisma/schema/integration.prisma` drop `familyIntegrationId` and its relation, the Google-only unique, and the family `Integration` rows (reseed, or a one-off step that turns each `provider = 'google'` row into an `IntegrationFamily` and points its products at it); add `integrationFamilyId`. No unique on `IntegrationFamily`'s key: an owner may hold several of one key, told apart by `name` (unique per owner among not-deleted rows, as `Integration.name`); a family made from a Kingdom family `Integration` row keeps that row's name. Drop `google`/`github` from Kingdom's `Provider` enum for the catalog's keys. `Credential.integrationId` becomes a polymorphic parent `integration | integrationFamily` with a dual id (R-2026-11-17-04), registered in `PolymorphismRegistry.Credential`.
2. **Registries and hooks.** Port the template diff: `PolymorphismRegistry.IntegrationFamily`, `AUDIT_ENABLED_MODELS`, `ImmutableFieldsOverrides`, `cacheKeysByModel`, the `integrationFamilyMembership` and `defaultIntegrationFamilies` hooks (register `DEFAULT_INTEGRATION_FAMILIES = ['inixiative']`, so every owner has the Chorus/Oracle family), `IntegrationFamilyKey`, `SETTING_TREES.IntegrationFamily`, `settingResourceKindsOf`, `fetchSettingResourceKinds`, `db:IntegrationFamily`. Entitlements anchored at a Google family `Integration` (a Signet granting `operate`) move to the `IntegrationFamily`.
3. **Connect paths.** `apps/api/src/integrations/google/services/connectGoogleFamily.ts`, `disconnectGoogleFamily.ts`, `apps/api/src/integrations/google/schemas/googleSchemas.ts`, `apps/api/src/modules/organization/controllers/organizationGoogleAuthorize.ts`, `apps/api/src/modules/integration/services/oauth/oauthStateRecord.ts`, `apps/api/src/integrations/github/services/connectGithub.ts`: a family is set up first (the owner `integrationFamilies` create routes, then the family consent writes a `Credential` whose parent is the family), and a product joins it through `createIntegration`'s `findOrCreateIntegrationFamilyToJoin` (the only family of its key; `integrationFamilyId` when several; with none, 422 for a product that signs in through the family, a new family for a grouping-only one). Kingdom's `GoogleProductPicker` / `ConnectGoogleModal` become the template shape: Integrations → Families, the family page's "Add product", the picker on Integrations.
4. **Delete the family special cases.** `apps/api/src/lib/credentials/familyManagedCredentialMessage.ts` and every refusal calling it or `isFamilyManaged` (`apps/api/src/modules/integration/controllers/integrationCreateCredential.ts`, `apps/api/src/modules/credential/controllers/credentialUpdate.ts`, `credentialRevoke.ts`, `apps/api/src/modules/integration/schemas/integrationSchemas.ts`, `apps/api/src/modules/integration/services/trackManagedCredentialAccess.ts`, `packages/ui/src/lib/integrationProviders.ts`, `apps/web/app/components/dashboard/IntegrationSetup.tsx`, `IntegrationMaintenance.tsx`); `authMethods` is the gate. `apps/api/src/lib/credentials/familyIsLive.ts` goes: a product is refused while its family is removed, which the cascade already gives. `apps/api/src/lib/credentials/lockFamilyUnit.ts` locks the `IntegrationFamily` row.
5. **Renewal.** `apps/api/src/lib/credentials/renewFamilyCredential.ts` (Google-only) folds into `renewCredential.ts`: a family credential renews with `refreshProviderCredential({ integrationFamily })`, an integration's with `{ provider }`; `apps/api/src/modules/credential/services/credentialRenewal.ts` and `claimRefreshToken` callers pass the family key, not `'google'`.
6. **Choosing a credential.** `apps/api/src/modules/access/services/eligibleCredential.ts` and `credentialAccessWhere.ts` (callers `accessDescribe.ts`, `authorizeRunBinding.ts`, `resolveRunBinding.ts`, `executeAccess.ts`, `apps/api/src/lib/credentials/credentialForExecution.ts`): the integration's own eligible credential first, then its family's when the provider lists `integrationFamily` (`providerAuthenticatesThroughIntegrationFamily`) or a custom integration's "use the family's connection" setting is on; every method check is `acceptedCredentialMethods(provider)`, never `authMethods.includes` (`integrationCreateCredential.ts`, `accessDescribe.ts`, `eligibleCredential.ts`).
7. **Catalog 0.3.0 renames.** `accessDescribe.ts` `providerFamily` → `findProvider(provider)?.integrationFamily`; `familyProducts` → `providersInIntegrationFamily` (`apps/web/app/components/dashboard/ConnectGoogleModal.tsx`, `GoogleFamilyCard.tsx`); `familyIntegrationId` readers in `apps/api/src/modules/me/services/readOverview.ts`, `apps/web/app/components/dashboard/GoogleCallbackPage.tsx`, `GoogleFamilyCard.tsx`, `GoogleProductPicker.tsx`, `apps/web/app/components/integrations/IntegrationDetailPage.tsx` read `integrationFamilyId` and the family page.
8. **Account supplied by host** per credential path: consent supplies it, a pasted token does not (decide in `isAccountSuppliedByHost`'s caller, from the credential's method).

Config: `versions.json` `holds["@inixiative/integrations"]` (below 0.3.0, owner inixiative-fb) is lifted by a config PR once this and the Kingdom port merge; not edited here. 0.4.0 (the api-client operations move) is a separate step.

