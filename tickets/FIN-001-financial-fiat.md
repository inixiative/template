# FIN-001: Financial System - Fiat

**Status**: 🚧 In Progress ([PR #329](https://github.com/inixiative/template/pull/329): billing accounts and a provider-agnostic `BillingClient` adapter, Polar.sh first)
**Assignee**: TBD
**Priority**: High
**Created**: 2026-02-06
**Updated**: 2026-12-17

---

## Overview

Implement traditional fiat payment processing with subscription management, usage metering, invoicing, and multi-currency support.

## Potential Providers

- **Paddle**: Merchant of record, handles tax/VAT
- **Lemon Squeezy**: Modern Paddle alternative
- **PayPal Commerce**: Global reach
- **Adyen**: Enterprise-grade, multi-currency
- **Braintree**: PayPal-owned, developer-friendly

## Key Components

- **Subscriptions**: Plan management, seat-based, usage-based
- **One-time payments**: Credits, addons
- **Invoicing**: Auto-generated, PDF download
- **Tax handling**: Automatic tax calculation
- **Multi-currency**: Support major currencies
- **Payment methods**: Cards, bank transfers, wallets
- **Dunning**: Failed payment recovery
- **Webhooks**: Payment events

## Reference

- TODO.md: Line 22 (Missing Deps - `stripe`)

## Related Tickets

- **Blocked by**: None (backlog item)
- **Blocks**: None

---

_Backlog stub - research and prioritize later_
