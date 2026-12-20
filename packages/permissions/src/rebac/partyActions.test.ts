import { describe, expect, it } from 'bun:test';
import { createPermissions } from '@template/permissions/client';
import { check } from '@template/permissions/rebac/check';
import { partyActions } from '@template/permissions/rebac/rebacSchemaRules';

const relationship = {
  id: 'r1',
  customerModel: 'Organization',
  customerOrganizationId: 'customer',
  customerOrganization: { id: 'customer' },
  providerModel: 'User',
  providerUserId: 'provider',
  providerUser: { id: 'provider' },
};

const holding = async (resource: string, id: string, action: 'read' | 'manage') => {
  const permix = createPermissions();
  await permix.setup({ resource, id, actions: { [action]: true } });
  return permix;
};

describe('partyActions: what one party may do, it may do to the record', () => {
  it('reaches the record through either party, whatever kind each one is', async () => {
    const customer = await holding('db:Organization', 'customer', 'manage');
    const provider = await holding('db:User', 'provider', 'manage');
    for (const party of [customer, provider])
      expect(check(party, 'customerRelationship', relationship, 'manage')).toBe(true);
  });

  it('keeps each party to its own level, and refuses everyone else', async () => {
    const reader = await holding('db:Organization', 'customer', 'read');
    expect(check(reader, 'customerRelationship', relationship, 'read')).toBe(true);
    expect(check(reader, 'customerRelationship', relationship, 'manage')).toBe(false);
    const stranger = await holding('db:Organization', 'stranger', 'manage');
    expect(check(stranger, 'customerRelationship', relationship, 'read')).toBe(false);
  });

  it('refuses an axis the table does not have', () => {
    expect(() => partyActions('db:CustomerRelationship', ['ownerModel'])).toThrow('ownerModel');
  });
});
