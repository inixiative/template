import { describe, expect, it } from 'bun:test';
import { isAuthenticatedTenantContext, tenantContextToKey } from '@template/ui/lib/tenantContext';
import type { TenantContext } from '@template/ui/store/types/tenant';

type Organization = NonNullable<TenantContext['organization']>;
type Space = NonNullable<TenantContext['space']>;

const organization = { id: 'o1', name: 'Acme', slug: 'acme' } as Organization;
const space = {
  id: 's1',
  organizationId: 'o1',
  name: 'Support',
  slug: 'support',
} as Space;

describe('tenantContext', () => {
  it('detects populated authenticated contexts', () => {
    expect(isAuthenticatedTenantContext({ type: 'public' }, 'u1')).toBe(false);
    expect(isAuthenticatedTenantContext({ type: 'unscoped' }, 'u1')).toBe(false);
    expect(isAuthenticatedTenantContext({ type: 'user' }, null)).toBe(false);
    expect(isAuthenticatedTenantContext({ type: 'user' }, 'u1')).toBe(true);
    expect(isAuthenticatedTenantContext({ type: 'organization' }, 'u1')).toBe(false);
    expect(isAuthenticatedTenantContext({ type: 'organization', organization }, 'u1')).toBe(true);
    expect(isAuthenticatedTenantContext({ type: 'space', organization }, 'u1')).toBe(false);
    expect(isAuthenticatedTenantContext({ type: 'space', organization, space }, 'u1')).toBe(true);
  });

  it('builds named column:value tenantContextToKey values and omits absent pairs', () => {
    expect(tenantContextToKey({ type: 'public' }, 'u1')).toBe('public');
    expect(tenantContextToKey({ type: 'unscoped' }, 'u1')).toBe('unscoped:userId:u1');
    expect(tenantContextToKey({ type: 'unscoped' }, null)).toBe('unscoped');
    expect(tenantContextToKey({ type: 'user' }, 'u1')).toBe('user:userId:u1');
    expect(tenantContextToKey({ type: 'user' }, 'u2')).toBe('user:userId:u2');
    expect(tenantContextToKey({ type: 'user' }, null)).toBe('user');
    expect(tenantContextToKey({ type: 'user' }, '')).toBe('user');
    expect(tenantContextToKey({ type: 'organization', organization }, 'u1')).toBe(
      'organization:organizationId:o1:userId:u1',
    );
    expect(tenantContextToKey({ type: 'organization', organization })).toBe(
      'organization:organizationId:o1',
    );
    expect(tenantContextToKey({ type: 'organization' }, 'u1')).toBe('organization:userId:u1');
    expect(tenantContextToKey({ type: 'space', organization, space }, 'u1')).toBe(
      'space:organizationId:o1:spaceId:s1:userId:u1',
    );
    expect(tenantContextToKey({ type: 'space', organization, space })).toBe(
      'space:organizationId:o1:spaceId:s1',
    );
    expect(tenantContextToKey({ type: 'space', organization }, 'u1')).toBe(
      'space:organizationId:o1:userId:u1',
    );
  });
});
