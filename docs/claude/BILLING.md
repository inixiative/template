# Billing (`FIN-001`)

<!-- toc:start -->

## Contents

- [Provider adapter (`apps/api/src/lib/billing/`)](#provider-adapter-appsapisrclibbilling)
  - [State is fetched, never read from a webhook](#state-is-fetched-never-read-from-a-webhook)
- [Data models (`packages/db/prisma/schema/`)](#data-models-packagesdbprismaschema)
- [Which account pays](#which-account-pays)
- [Settings](#settings)
- [Who sees and uses an account](#who-sees-and-uses-an-account)
- [UI (`packages/ui/src/components/billing/`)](#ui-packagesuisrccomponentsbilling)

<!-- toc:end -->

Fiat billing: who holds a payment account, which account pays for what, the provider's current state, and metered usage. **No feature gating lives here.** Feature flags (`FEAT-003`) will target billing state through `Segment`s.

## Provider adapter (`apps/api/src/lib/billing/`)

- `types.ts` defines `BillingClient`, the contract every provider meets: `ensureCustomer`, `updateCustomer`, `createSetupSession`, `createPortalSession`, `cancelBillingAccount`, `fetchBillingAccountState`, `ingestUsageEvents`, `parseWebhook`.
- `billingClients.ts` registers clients in `billingRegistry`. An existing account always uses the client of its own `provider`, which never changes. `defaultBillingClient` picks the provider of a new account.
- `client/polar.ts` is the first client (Polar, a merchant of record). Outside production it talks to Polar's sandbox.
  - A customer is a Polar **team** whose owner member holds the billing email. Polar allows one individual customer per email, so a team is what lets two accounts share one.
  - Setup is a checkout of the pay-as-you-go product (`POLAR_PAY_AS_YOU_GO_PRODUCT_ID`), which captures a card. The portal opens through a customer session, without a Polar login.
  - Cancelling revokes the subscription first, then deletes the customer. Deleting the customer alone would drop usage that has not been billed yet.
  - Webhook signatures are checked with `standardwebhooks`.

### State is fetched, never read from a webhook

A webhook only names the customer whose state may have changed. `syncBillingAccount` then fetches that customer's current state and stores it, inside the owner's lock. A webhook that arrives twice, late or out of order therefore ends at the same state, so there is no table of handled webhooks. `POST /api/v1/billingAccount/:id/sync` does the same fetch on request.

## Data models (`packages/db/prisma/schema/`)

- **`BillingAccount`** is owned by a `User`, `OrganizationUser`, `Organization`, `Space` or `SpaceUser`. An owner may hold any number, and exactly one is the default while any exist:
  - The first account becomes the default. Making another one the default moves it.
  - The default cannot be unset directly, nor deleted while other accounts exist. The last account can be deleted.
  - Deleting an account sets it `canceled`, emits `billingAccount.statusChanged` and cancels it at the provider through the `cancelBillingAccount` job. A deleted account is never revived (`SKIP_REVIVE`).
- **`BillingResource`** assigns an account to a `Space`, `OrganizationUser`, `SpaceUser`, `Project` or `ProjectIntegration`. The account's owner must be the resource's owner or contain it. A resource has at most one, so assigning another account replaces it.

## Which account pays

`resolveBillingAccount` starts at the record and walks outwards. At each step an assigned account (`BillingResource`) wins over the owner's default account.

| Record | Steps |
|---|---|
| `ProjectIntegration` | itself → its `Project` → the project's owner |
| `Project` | itself → its owner |
| `SpaceUser` | itself → `OrganizationUser` → `Space` → `Organization` |
| `OrganizationUser`, `Space` | itself → `Organization` |
| `User`, `Organization` | itself |

An account that is `pastDue` or `expired` is still the answer. Moving on to the next step would silently charge someone else's card.

`GET /api/v1/billingAccount/resolve?resourceModel=&resourceId=` returns the answer to anyone who can `read` the record, and a uniform `403` when the record is missing or unreadable. A caller who cannot read the account gets its `status`, `source` and `resolvedFromModel`, with `billingAccount: null`.

## Settings

All are in the `billing` branch of the setting trees and off by default.

| Setting | On | Effect |
|---|---|---|
| `allowSpaceBilling` | `Organization` | its spaces may hold accounts |
| `allowOrganizationUserBilling` | `Organization` | its members may hold accounts |
| `allowSpaceUserBilling` | `Space` and `OrganizationUser` | a space member may hold accounts, when both are on and the organization allows either of the two above |
| `shareAccountsWithMembers` | `Organization`, `Space` | its accounts are shared with members unless an account says otherwise |

When an owner is not allowed, its accounts are skipped in the walk above. The `reconcileBillingGovernance` job also deletes the `BillingResource` rows that point at them.

## Who sees and uses an account

- `Organization` and `Space` accounts are visible to whoever manages the owner. Members can use one when it is shared: its own `sharing` (`on` or `off`), or the owner's setting when that is `inherit`. `isShared` stores the result, so permission checks and list queries read one column. An `Entitlement` can share a single private account.
- `User`, `OrganizationUser` and `SpaceUser` accounts belong to that person alone. Organization and space owners cannot read or delete them. Removing the member deletes them.
- Redacting a user clears `name` and `billingEmail` on every account they own, deleted ones included. Polar still holds both. Its customer deletion accepts `anonymize=true`, which `FIN-001` tracks.

## UI (`packages/ui/src/components/billing/`)

- `BillingAccountsSection` lists, adds and manages the accounts of the current tenant, or of the signed-in member within it.
- `ResourceBillingAccountSelector` shows which account pays for one resource and assigns another.

No page mounts either yet.
