import '../../packages/ui/src/test/setup';
import { afterEach, describe, expect, it, onTestFinished } from 'bun:test';
import { act } from 'react';
import { navConfig as admin } from '../../apps/admin/app/config/nav';
import { navConfig as superadmin } from '../../apps/superadmin/app/config/nav';
import { Route as authenticated } from '../../apps/superadmin/app/routes/_authenticated';
import { navConfig as web } from '../../apps/web/app/config/nav';
import { useAppStore } from '../../packages/ui/src/store';
import type { PermissionsSlice } from '../../packages/ui/src/store/types/permissions';
import type { TenantContext } from '../../packages/ui/src/store/types/tenant';
import { renderNavigation } from '../../packages/ui/src/test/renderNavigation';

const initial = useAppStore.getState();
const organization = { id: 'org' } as NonNullable<TenantContext['organization']>;
const space = { id: 'space', organizationId: organization.id } as NonNullable<
  TenantContext['space']
>;

afterEach(() => {
  useAppStore.setState(initial);
});

const setAccess = (check: PermissionsSlice['permissions']['check']) => {
  act(() => useAppStore.setState({ permissions: { ...initial.permissions, check } }));
};

for (const [app, config] of Object.entries({ web, admin })) {
  describe(app, () => {
    for (const context of [
      { type: 'user' },
      { type: 'organization', organization },
      { type: 'space', organization, space },
    ] as const) {
      it(`filters ${context.type} navigation by permission`, async () => {
        useAppStore.setState({ tenant: { ...initial.tenant, context } });
        setAccess(() => false);
        const view = await renderNavigation(config);
        expect(view.queryByText('Dashboard')).toBeNull();
        expect(view.queryByText('Projects')).toBeNull();
        expect(view.queryByText('Users')).toBeNull();
        expect(view.queryByText('Settings')).toBeNull();

        setAccess((model, _, action) => model === context.type && action === 'read');
        expect(view.getByText('Dashboard')).toBeDefined();
        expect(view.getByText('Projects')).toBeDefined();
        expect(!!view.queryByText('Users')).toBe(context.type === 'organization');
        act(() => view.getByLabelText('Expand Settings').click());
        expect(view.getByText('Profile')).toBeDefined();
        expect(view.queryByText('Tokens')).toBeNull();
        expect(view.queryByText('Auth Providers')).toBeNull();
        expect(view.queryByText('Update')).toBeNull();

        setAccess(
          (model, _, action) =>
            model === context.type && (action === 'read' || action === 'operate'),
        );
        expect(view.getByText('Tokens')).toBeDefined();
        expect(view.queryByText('Auth Providers')).toBeNull();
        expect(view.queryByText('Update')).toBeNull();

        setAccess(
          (model, _, action) =>
            model === context.type && (action === 'read' || action === 'manage'),
        );
        expect(!!view.queryByText('Update')).toBe(context.type === 'space');
        expect(view.queryByText('Auth Providers')).toBeNull();

        setAccess((model) => model === context.type);
        expect(view.queryByText('Auth Providers')).toBeNull();
        expect(view.queryByText('Transfer')).toBeNull();
      });
    }

    it('hides disabled transfer nav items even for an organization owner inside a space', async () => {
      useAppStore.setState({
        tenant: { ...initial.tenant, context: { type: 'space', organization, space } },
      });
      setAccess(
        (model, record, action) =>
          (model === 'space' && action === 'read') ||
          (model === 'organization' && record.id === organization.id && action === 'own'),
      );
      const view = await renderNavigation(config);
      act(() => view.getByLabelText('Expand Settings').click());
      expect(view.queryByText('Auth Providers')).toBeNull();
      expect(view.queryByText('Transfer')).toBeNull();
      expect(view.queryByText('Incoming Transfers')).toBeNull();
      expect(view.queryByText('Update')).toBeNull();
    });
  });
}

describe('superadmin layout', () => {
  for (const isSuperadmin of [true, false]) {
    it(
      isSuperadmin ? 'opens user navigation from public context' : 'refuses a regular user',
      async () => {
        const { happyDOM } = window as unknown as { happyDOM: { setURL: (url: string) => void } };
        const previous = window.location.href;
        happyDOM.setURL('https://app.example.test/dashboard');
        onTestFinished(() => happyDOM.setURL(previous));
        useAppStore.getState().permissions.clear();
        const { permissions } = useAppStore.getState();
        permissions.permix.setSuperadmin(isSuperadmin);
        useAppStore.setState({
          auth: { ...initial.auth, isAuthenticated: true },
          permissions: { ...permissions, check: () => true },
        });
        const view = await renderNavigation(superadmin, authenticated.options.component);
        expect(!!view.queryByText('Dashboard content')).toBe(isSuperadmin);
        expect(!!view.queryByText('Users')).toBe(isSuperadmin);
        expect(!!view.queryByText('Access denied')).toBe(!isSuperadmin);
      },
    );
  }
});
