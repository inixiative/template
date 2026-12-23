# FEAT-039: Members as Customer Relationship Parties, and Asking to Become One

**Status**: 📋 Backlog. The shape below needs Aron's yes before it is built.
**Priority**: Medium
**Related**: [FEAT-021: Segments](./FEAT-021-segments.md), `docs/claude/ARTIFACTS.md` (*Sharing directly, or through a customer relationship*), template #396 (`partyActions`), [API-005](./API-005-route-permission-tags.md)
**Created**: 2026-12-20

---

## The ask

Aron, 2026-12-20, after #396 made both sides of a `CustomerRelationship` equal parties:

> "Should members be customers and providers too? I'm not sure how you could grant someone. I suppose so. I suppose let's just make it the full thing, but the problem is you really can't give someone. Maybe you could give their membership a customer relation."

Earlier decisions this builds on:

- "Users are first class customers… that's why customerRef is totally polymorphic" (2026-03-29 planning).
- Inquiries go from any party to any party (2026-10-07), and members may become inquiry parties (R-2026-11-20-03).
- A member arm carries the full owner chain (R-2026-11-19-02).

## Why members

Today a party is a User, an Organization or a Space. A person who is a customer only through their job (Bob, at Beta) has two bad options:

- **Bob's personal user.** The relationship outlives his job at Beta.
- **Beta itself.** A file shared through the relationship opens to everyone at Beta who reads Beta's shares.

With his membership (`OrganizationUser` Bob@Beta) as the party:

- the relationship ends when he leaves Beta;
- it reaches Bob, not his colleagues, in the same way a share to a member row reaches only that member today (`memberRule` in `packages/permissions/src/rebac/artifactResourcePermission.ts`).

## "You can't give someone": nothing creates a relationship today

Nothing in the app creates a `CustomerRelationship`. There is no route and no inquiry type; rows come from factories and seeds, and `customerRelationship.created` is emitted only by those writes. So the question is not only about members: making someone your customer, or your provider, binds them, and it should take their yes.

The proposal is one inquiry type, `requestCustomerRelationship`:

- **Who sends and receives it:** any party to any party. The source is the side asking, and the target is the side being asked.
- **The request names:** which side each party takes, and `acceptedKinds`.
- **Who resolves it:** whoever may `manage` the target party. For a member, that is the member themself (the `memberRule` reading), not the organization's admins. This answers "give their membership a customer relation": the relationship is offered to the membership, and that membership accepts.
- **Approving it:** creates the row, through the inquiry's own approval path.

## Specimen

```prisma
enum CustomerModel { User Organization Space OrganizationUser SpaceUser }
enum ProviderModel { User Organization Space OrganizationUser SpaceUser }

model CustomerRelationship {
  // existing User / Organization / Space arms unchanged
  customerOrganizationUserId String? @db.VarChar(36)
  customerSpaceUserId        String? @db.VarChar(36)
  providerOrganizationUserId String? @db.VarChar(36)
  providerSpaceUserId        String? @db.VarChar(36)
  // member arms carry the owner chain (R-2026-11-19-02): organizationId, spaceId, userId on each side
}
```

```ts
// schema.ts: partyActions keeps one rule per axis. The member arms walk the member row, as a share to a member does.
'db:CustomerRelationship': {
  actions: partyActions('db:CustomerRelationship', ['customerModel', 'providerModel']),
},
```

`partyActions` already walks each kind through `kindRules.ruleActionThroughEachKind`. What has to change is what a member row answers to `manage` and `read`:

- **As #396 left it:** every colleague `read`s and admins `manage`, but the member does not. This is wrong for a party.
- **Proposed:** the member row answers as `memberRule` does: `operate` on the row (the member, or a `full` token on it), or `own` where the owner reaches members' content (owners are not admins, 10-18).

Where that rule lives is the one design point to settle with the specimen: a kind override passed to `partyActions`, or a `db:OrganizationUser` action that already means "acts as this member".

## Also in scope

- **The artifact permission lists.** `ownerArtifactPermissionsQuery` gates customer-relationship shares on `isBindableOwnerModel`, so it skips member parties. It has to use the owner-keys form (`wherePolymorphicSideIsOneOf` / `injectAncestorOwnerKeys`) instead, so a member's list shows shares made through its relationships.
- **Cache clearing.** `clearSpaceRowCaches` and the membership caches clear the new arms.
- **Lifecycle.** Removing the member tombstones its relationships (the cascade registry), and a revived member brings them back, as for its other owned rows.
- **Segments.** A provider that is a member segments its own customers, so `Segment.ownerModel` follows `ProviderModel` (FEAT-021).

## Tests

- Bob@Beta accepts an offer from Acme. A file Acme shares through the relationship reaches Bob, and not Beta's admin or his colleague.
- Bob leaves Beta. The relationship and its shares end, and his personal user never had them.
- Beta's admin cannot accept a relationship offered to Bob's membership.
- A stranger cannot make Acme its provider without Acme's yes.

## Open questions for Aron

1. Should a member's side be resolved by the member alone? Or should the organization's owners resolve it too, since they reach members' content?
2. When both sides are the same tenant's own records (a space making its organization a customer), should approval be automatic, or should there be a plain create route as well?
3. Should a relationship with a member end when the member leaves (recommended), or move to the person's user?
