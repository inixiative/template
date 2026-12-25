# FIN-001: Financial System — Fiat Billing

**Status**: 🚧 In Progress ([PR #329](https://github.com/inixiative/template/pull/329))
**Priority**: High
**Created**: 2026-02-06
**Updated**: 2026-12-25

---

## Overview

Fiat billing in `template`: billing accounts, a provider adapter (Polar first), assigning an account to a resource, the settings that decide who may hold accounts, and metered usage. How it works: [docs/claude/BILLING.md](../docs/claude/BILLING.md).

**Out of scope:** feature gating (waits for `FEAT-003`), custom card forms, custom invoice PDFs, and billing on behalf of other sellers.

## Decisions

- **The provider sits behind an adapter.** Accounts keep the provider they were created with, so a second provider can be added without moving existing customers.
- **Polar first.** It is the merchant of record, so it handles sales tax and invoices. Its hosted checkout and portal cover card entry.
- **All five owner models can hold accounts.** Personal, member, space and organization cards are all real cases, and one card per owner is too few.
- **The owner always has a default account while it has any.** Otherwise a resource could have accounts above it and still nobody to charge.
- **A resource that has an account assigned never falls back to another one**, even when that account is past due. Falling back would charge a card its owner did not choose.
- **Accounts are private until shared.** Seeing a card and being able to charge it are both sensitive.
- **Webhooks trigger a fetch and carry no state.** Fetching the current state makes duplicate, late and out-of-order webhooks harmless, so nothing has to record which ones were handled.

## Remaining

- [ ] Mount `BillingAccountsSection` and `ResourceBillingAccountSelector` on pages.
- [ ] Run setup, portal, webhook, usage and cancellation against Polar's sandbox with a real product. The adapter was checked against Polar's source and with canned replies, not end to end. Include a checkout that is still open when its account is deleted: completing it later could start a subscription on a customer we no longer track. Also check that the last usage bill still completes: cancelling revokes the subscriptions and then deletes the customer straight away. And check whether the portal lets a customer add members: changing the billing name or email looks for the owner on the first page of members only.
- [ ] Erase a redacted person at Polar. Redaction clears our copy of the name, email and card summary; Polar keeps its own. Its `DELETE /v1/customers/{id}` accepts `anonymize=true`.
- [ ] Send usage. `ingestUsageEvents` exists and nothing calls it yet.
