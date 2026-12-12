import { describe, expect, it } from 'bun:test';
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
