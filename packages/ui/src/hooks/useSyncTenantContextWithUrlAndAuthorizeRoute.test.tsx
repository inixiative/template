/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import type { NavConfig } from '@template/ui/components/layout/navigationTypes';
import { useRegisterNavigation } from '@template/ui/hooks/useRegisterNavigation';
import { useSyncTenantContextWithUrlAndAuthorizeRoute } from '@template/ui/hooks/useSyncTenantContextWithUrlAndAuthorizeRoute';
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
import { useAppStore } from '@template/ui/store';
import { act, cleanup, render, waitFor } from '@testing-library/react';

const ORG = '01a12b8e-1111-7000-8000-000000000001';
const OTHER_ORG = '01a12b8e-1111-7000-8000-000000000002';

const dashboard = [{ label: 'Dashboard', path: '/dashboard' }];
const navConfig: NavConfig = {
  user: dashboard,
  organization: dashboard,
  space: dashboard,
  public: dashboard,
};

const initialState = useAppStore.getState();

const Root = () => {
  useRegisterNavigation(navConfig);
  useSyncTenantContextWithUrlAndAuthorizeRoute();
  return null;
};

const renderAt = (entry: string) => {
  const router = createRouter({
    routeTree: createRootRoute({ component: Root }),
    history: createMemoryHistory({ initialEntries: [entry] }),
  });
  render(
    <QueryClientProvider client={createAppQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const context = () => useAppStore.getState().tenant.context;
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

beforeEach(() => {
  useAppStore.setState((state) => ({
    auth: {
      ...state.auth,
      isAuthenticated: true,
      organizations: {
        [ORG]: { id: ORG, name: 'Acme' },
        [OTHER_ORG]: { id: OTHER_ORG, name: 'Globex' },
      } as never,
    },
  }));
});

afterEach(() => {
  cleanup();
  useAppStore.setState(initialState);
});

describe('switching context from the picker', () => {
  it('switches from an organization back to personal, and the URL drops ?org', async () => {
    const router = renderAt(`/dashboard?org=${ORG}`);
    await waitFor(() => expect(context().organization?.id).toBe(ORG));

    act(() => useAppStore.getState().tenant.switchToUserContext());
    await settle();

    expect(context().type).toBe('user');
    expect(router.state.location.search).not.toHaveProperty('org');
  });

  it('switches from one organization to another, and the URL follows', async () => {
    const router = renderAt(`/dashboard?org=${ORG}`);
    await waitFor(() => expect(context().organization?.id).toBe(ORG));

    act(() => {
      useAppStore.getState().tenant.switchToOrganizationContext(OTHER_ORG);
    });
    await settle();

    expect(context().organization?.id).toBe(OTHER_ORG);
    expect(router.state.location.search).toMatchObject({ org: OTHER_ORG });
  });

  it('applies ?org from the link once the organizations load', async () => {
    const organizations = useAppStore.getState().auth.organizations;
    useAppStore.setState((state) => ({ auth: { ...state.auth, organizations: {} } }));
    renderAt(`/dashboard?org=${ORG}`);
    await settle();
    expect(context().organization).toBeUndefined();

    act(() => {
      useAppStore.setState((state) => ({ auth: { ...state.auth, organizations } }));
    });

    await waitFor(() => expect(context().organization?.id).toBe(ORG));
  });
});

describe('following a link that names another context', () => {
  const settings = [...dashboard, { label: 'Settings', path: '/settings' }];

  beforeEach(() => {
    navConfig.user = settings;
    navConfig.organization = settings;
  });

  afterEach(() => {
    navConfig.user = dashboard;
    navConfig.organization = dashboard;
  });

  it('opens the page the link points to, not the dashboard', async () => {
    const router = renderAt('/dashboard');
    act(() => useAppStore.getState().tenant.switchToUserContext());
    await settle();

    act(() => router.history.push(`/settings?org=${ORG}`));
    await settle();

    expect(context().organization?.id).toBe(ORG);
    expect(router.state.location.pathname).toBe('/settings');
    expect(router.state.location.search).toMatchObject({ org: ORG });
  });

  it('still goes to the dashboard when the picker changes the context on that page', async () => {
    const router = renderAt('/settings');
    act(() => useAppStore.getState().tenant.switchToUserContext());
    await settle();

    act(() => {
      useAppStore.getState().tenant.switchToOrganizationContext(ORG);
    });
    await settle();

    expect(context().organization?.id).toBe(ORG);
    expect(router.state.location.pathname).toBe('/dashboard');
  });
});

describe('unscoped routes', () => {
  const picker = [{ label: 'Workspace Picker', path: '/pick' }];

  beforeEach(() => {
    navConfig.unscoped = picker;
  });

  afterEach(() => {
    navConfig.unscoped = undefined;
  });

  it('enters unscoped context on cold load without redirecting to dashboard', async () => {
    const router = renderAt('/pick');
    await settle();

    expect(context().type).toBe('unscoped');
    expect(router.state.location.pathname).toBe('/pick');
  });

  it('switches to unscoped and strips ?org when navigating from an organization page', async () => {
    const router = renderAt(`/dashboard?org=${ORG}`);
    await waitFor(() => expect(context().organization?.id).toBe(ORG));

    act(() => router.history.push('/pick'));
    await settle();

    expect(context().type).toBe('unscoped');
    expect(router.state.location.pathname).toBe('/pick');
    expect(router.state.location.search).not.toHaveProperty('org');
  });

  it('navigates to dashboard when picking an organization from an unscoped page', async () => {
    const router = renderAt('/pick');
    await waitFor(() => expect(context().type).toBe('unscoped'));

    act(() => {
      useAppStore.getState().tenant.switchToOrganizationContext(ORG);
    });
    await settle();

    expect(context().type).toBe('organization');
    expect(context().organization?.id).toBe(ORG);
    expect(router.state.location.pathname).toBe('/dashboard');
    expect(router.state.location.search).toMatchObject({ org: ORG });
  });

  it('keeps the named organization when following an ?org link from an unscoped page', async () => {
    const settings = [...dashboard, { label: 'Settings', path: '/settings' }];
    navConfig.user = settings;
    navConfig.organization = settings;
    try {
      const router = renderAt('/pick');
      await waitFor(() => expect(context().type).toBe('unscoped'));

      act(() => router.history.push(`/settings?org=${ORG}`));
      await settle();

      expect(context().type).toBe('organization');
      expect(context().organization?.id).toBe(ORG);
      expect(router.state.location.pathname).toBe('/settings');
      expect(router.state.location.search).toMatchObject({ org: ORG });

      act(() => router.history.push('/pick'));
      await waitFor(() => expect(context().type).toBe('unscoped'));

      act(() => router.history.push(`/dashboard?org=${ORG}`));
      await settle();

      expect(context().type).toBe('organization');
      expect(context().organization?.id).toBe(ORG);
      expect(router.state.location.pathname).toBe('/dashboard');
      expect(router.state.location.search).toMatchObject({ org: ORG });
    } finally {
      navConfig.user = dashboard;
      navConfig.organization = dashboard;
    }
  });
});

describe('spoofing', () => {
  const EMAIL = 'viewer@example.test';
  const setSpoof = mock(async (_email: string | null) => {});
  const spoofUserEmail = () => useAppStore.getState().auth.spoofUserEmail;

  beforeEach(() => {
    setSpoof.mockReset();
    setSpoof.mockImplementation(async (email) => {
      if (setSpoof.mock.calls.length > 5) return;
      useAppStore.setState((state) => ({ auth: { ...state.auth, spoofUserEmail: email } }));
    });
    useAppStore.setState((state) => ({ auth: { ...state.auth, setSpoof } }));
  });

  it('started from the menu, it is set once and the URL follows; ended there, the URL drops it', async () => {
    const router = renderAt('/dashboard');
    await settle();

    await act(() => useAppStore.getState().auth.setSpoof(EMAIL));
    await settle();
    expect(spoofUserEmail()).toBe(EMAIL);
    expect(router.state.location.search).toMatchObject({ spoof: EMAIL });

    await act(() => useAppStore.getState().auth.setSpoof(null));
    await settle();
    expect(spoofUserEmail()).toBeNull();
    expect(router.state.location.search).not.toHaveProperty('spoof');
    expect(setSpoof.mock.calls).toEqual([[EMAIL], [null]]);
  });

  it('started from a link, it is set once and the URL keeps it; going to a URL without it ends it', async () => {
    const router = renderAt(`/dashboard?spoof=${EMAIL}`);
    await settle();
    expect(spoofUserEmail()).toBe(EMAIL);
    expect(router.state.location.search).toMatchObject({ spoof: EMAIL });

    act(() => router.history.push('/dashboard'));
    await settle();
    expect(spoofUserEmail()).toBeNull();
    expect(router.state.location.search).not.toHaveProperty('spoof');
    expect(setSpoof.mock.calls).toEqual([[EMAIL], [null]]);
  });
});
