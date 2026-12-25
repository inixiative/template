import { describe, expect, expectTypeOf, it } from 'bun:test';
import { readOwnPath } from '@inixiative/json-rules';
import type { PolymorphicModel } from '@template/db/registries/polymorphicSchemaTypes';
import { nestIncludedRelations } from '@template/db/utils/nestIncludedRelations';

describe('nestIncludedRelations', () => {
  const keys = { organizationId: 'o', spaceId: 's', userId: 'u' };
  const token = {
    id: 't',
    ownerModel: 'Integration',
    ...keys,
    integrationId: 'i',
    integration: { id: 'i', ownerModel: 'SpaceUser', ...keys },
    spaceUser: { id: 'su', ...keys, role: 'member' },
    space: { id: 's', organizationId: 'o' },
    organization: { id: 'o' },
    user: { id: 'u' },
  };

  it('accepts only registered polymorphic root models', () => {
    expectTypeOf<Parameters<typeof nestIncludedRelations>[0]>().toEqualTypeOf<PolymorphicModel>();
  });

  it('links copies of the included rows across several levels without changing the input', () => {
    const nested = nestIncludedRelations('Token', token);
    expect(nested.integration).toHaveProperty('spaceUser.space.organization', token.organization);
    expect(nested.integration).toHaveProperty('spaceUser.user', token.user);
    expect(nested.integration).toHaveProperty('spaceUser.role', 'member');
    expect(nested.spaceUser).not.toBe(token.spaceUser);
    expect(token.integration).not.toHaveProperty('spaceUser');
    expect(token.spaceUser).not.toHaveProperty('space');
    expect(token.space).not.toHaveProperty('organization');
  });

  it('keeps empty and single-item arrays as arrays', () => {
    expect(nestIncludedRelations('Inquiry', [])).toEqual([]);
    const integrations = [
      { ...token.integration, space: token.space, organization: token.organization },
    ] as const;
    const nested = nestIncludedRelations('Integration', integrations);
    expectTypeOf(nested).toEqualTypeOf<typeof integrations>();
    expect(nested).toHaveLength(1);
    expect(nested[0].space).toHaveProperty('organization', token.organization);
  });

  it('links only the membership included on the same row, even when keys match across rows', () => {
    const [first, second] = nestIncludedRelations('Token', [
      token,
      { ...token, id: 'other', spaceUser: null },
    ] as const);
    expect(first.integration).toHaveProperty('spaceUser', first.spaceUser);
    expect(second.integration).not.toHaveProperty('spaceUser');
    expect(second.spaceUser).toBeNull();
  });

  it('links a token to its own side when the requester is also its owner', () => {
    const user = token.user;
    const inquiry = {
      type: 'changeEntitlements',
      sourceModel: 'User',
      sourceUserId: user.id,
      sourceUser: user,
      targetModel: 'Token',
      targetTokenId: token.id,
      targetToken: { id: token.id, ownerModel: 'User', userId: user.id },
      targetUserId: user.id,
    };
    const [full, partial] = nestIncludedRelations('Inquiry', [
      { ...inquiry, targetUser: user },
      inquiry,
    ] as const);
    expect<unknown>(readOwnPath(full.targetToken, 'user')).toBe(full.targetUser);
    expect(partial.targetToken).not.toHaveProperty('user');
  });

  it('never uses a recipient as a missing sender on a communication log', () => {
    const log = nestIncludedRelations('CommunicationLog', {
      senderModel: 'OrganizationUser',
      senderOrganizationId: keys.organizationId,
      senderUserId: keys.userId,
      senderOrganizationUser: { organizationId: keys.organizationId, userId: keys.userId },
      recipientUserId: keys.userId,
      recipientUser: token.user,
    });
    expect(log.senderOrganizationUser).not.toHaveProperty('user');
  });

  it('keeps audit context separate from both the actor and the subject', () => {
    const log = nestIncludedRelations('AuditLog', {
      subjectModel: 'OrganizationUser',
      subjectId: 'm',
      subjectUserId: keys.userId,
      subjectOrganizationId: keys.organizationId,
      subjectOrganizationUser: {
        id: 'm',
        userId: keys.userId,
        organizationId: keys.organizationId,
      },
      actorTokenId: token.id,
      actorToken: { id: token.id, ownerModel: 'User', userId: keys.userId },
      contextUserId: keys.userId,
      contextUser: token.user,
    });
    expect(log.actorToken).not.toHaveProperty('user');
    expect(log.subjectOrganizationUser).not.toHaveProperty('user');
  });

  it('does not overwrite a supplied null or infer a row that was not included', () => {
    const nested = nestIncludedRelations('Token', {
      ...token,
      integration: { ...token.integration, spaceUser: null },
    });
    expect(nested.integration.spaceUser).toBeNull();
    expect(nested.integration).not.toHaveProperty('organizationUser');
  });

  it('rejects an included membership if even one key column differs', () => {
    const nested = nestIncludedRelations('Token', {
      ...token,
      spaceUser: { ...token.spaceUser, userId: 'someone-else' },
    });
    expect(nested.spaceUser).toBeNull();
    expect(nested.integration).not.toHaveProperty('spaceUser');
  });
});
