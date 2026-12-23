import { afterEach, describe, expect, it } from 'bun:test';
import type { MeReadResponses } from '@template/sdk';
import { useAppStore } from '@template/ui/store';
import { act, cleanup, renderHook } from '@testing-library/react';

type UserWithRelations = MeReadResponses[200]['data'];

const organization = { id: 'org-1' };
const space = { id: 'space-1', organizationId: 'org-1' };

const installFor = (me: Record<string, unknown>) =>
  useAppStore
    .getState()
    .permissions.installPermissionsForUser({ id: 'user-1', ...me } as unknown as UserWithRelations);

const organizationMember = (role: string) => ({
  organizationUsers: [{ id: 'orgUser-1', role, organizationId: 'org-1', targetEntitlements: [] }],
});

const spaceMember = (role: string) => ({
  spaceUsers: [
    {
      id: 'spaceUser-1',
      role,
      organizationId: 'org-1',
      spaceId: 'space-1',
      targetEntitlements: [],
    },
  ],
});

const can: ReturnType<typeof useAppStore.getState>['permissions']['check'] = (...args) =>
  useAppStore.getState().permissions.check(...args);

describe('permissions slice', () => {
  afterEach(() => {
    cleanup();
    useAppStore.getState().permissions.clear();
  });

  it('gives an organization role its actions on that organization only', async () => {
    await installFor(organizationMember('member'));

    expect(can('organization', organization, 'operate')).toBe(true);
    expect(can('organization', organization, 'manage')).toBe(false);
    expect(can('organization', { id: 'org-2' }, 'read')).toBe(false);
  });

  it('gives a space role its actions on that space, and none on its organization', async () => {
    await installFor(spaceMember('admin'));

    expect(can('space', space, 'manage')).toBe(true);
    expect(can('space', space, 'own')).toBe(false);
    expect(can('space', { ...space, id: 'space-2' }, 'read')).toBe(false);
    expect(can('organization', organization, 'manage')).toBe(false);
  });

  it('lets a superadmin do everything', async () => {
    await installFor({ platformRole: 'superadmin' });

    expect(can('organization', { id: 'any-org' }, 'own')).toBe(true);
  });

  it('a second install replaces the first: a removed membership grants nothing', async () => {
    await installFor(organizationMember('owner'));
    await installFor({});

    expect(can('organization', organization, 'read')).toBe(false);
  });

  it('a superadmin who spoofs a user holds only what that user holds', async () => {
    await installFor({ platformRole: 'superadmin' });
    await installFor(organizationMember('viewer'));

    expect(useAppStore.getState().permissions.permix.isSuperadmin()).toBe(false);
    expect(can('organization', organization, 'read')).toBe(true);
    expect(can('organization', organization, 'manage')).toBe(false);
  });

  it('a mounted component sees the permissions installed after it rendered', async () => {
    const { result } = renderHook(() =>
      useAppStore((state) => state.permissions).check('organization', organization, 'own'),
    );
    expect(result.current).toBe(false);

    await act(() => installFor(organizationMember('owner')));
    expect(result.current).toBe(true);
  });

  it('clear leaves nothing granted', async () => {
    await installFor(organizationMember('owner'));
    useAppStore.getState().permissions.clear();

    expect(can('organization', organization, 'read')).toBe(false);
  });
});
