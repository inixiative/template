/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, beforeEach, expect, mock, spyOn, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { buildUser } from '@template/db/test';
import {
  type AuthProviderReadManyResponse,
  contactInfoQueryKey,
  organizationReadAuthProviderQueryKey,
} from '@template/sdk';
import { HTTP_ERROR_MAP } from '@template/shared/errors';
import { LoginForm } from '@template/ui/components/auth/LoginForm';
import { SignUpForm } from '@template/ui/components/auth/SignUpForm';
import { UserMenu } from '@template/ui/components/layout/UserMenu';
import { createAuthGuards } from '@template/ui/guards/authGuard';
import {
  clearToken,
  fetchStoredTokenAndClearIfExpired,
  setToken,
  storedTokenExpiry,
} from '@template/ui/lib/auth/token';
import type { EmailAuthMethod } from '@template/ui/lib/auth/types';
import { createAppQueryClient } from '@template/ui/lib/createAppQueryClient';
import { MASTER_DATA_QUERIES } from '@template/ui/lib/masterData';
import type { ApiWebsocket } from '@template/ui/lib/ws/createApiWebsocket';
import { useAppStore } from '@template/ui/store';
import { EDITOR_DRAFT } from '@template/ui/store/editors/editorKey';
import { createTestStore } from '@template/ui/test';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const method: EmailAuthMethod = {
  type: 'email',
  email: 'signup@example.test',
  name: 'Signup Test',
  password: 'test-password',
};
const token = 'eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJzeW50aGV0aWMifQ.c2lnbmF0dXJl';
const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
const requestUrlOf = (input: RequestInfo | URL) => {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
};

let requests: Array<{ path: string; authorization: string | null }>;
let respond: (path: string, body?: BodyInit | null) => Response | Promise<Response>;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let store: ReturnType<typeof createTestStore>;
let authenticate: ReturnType<typeof mock>;
let socketLogout: ReturnType<typeof mock>;
const initialState = useAppStore.getState();
const { happyDOM } = window as unknown as { happyDOM: { setURL: (url: string) => void } };
let originalURL: string;

beforeEach(() => {
  originalURL = window.location.href;
  happyDOM.setURL('https://app.example.test/signup?redirectTo=%2Fsettings%2Fprofile');
  clearToken();
  requests = [];
  respond = () => Response.json({ message: 'Unexpected request' }, { status: 400 });
  const intercept = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(requestUrlOf(input)).pathname;
    const headers = new Headers(
      init?.headers ??
        (typeof input === 'object' && 'headers' in input ? input.headers : undefined),
    );
    requests.push({ path, authorization: headers.get('authorization') });
    return respond(path, init?.body);
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
  authenticate = mock(() => {});
  socketLogout = mock(() => {});
  const websocket = {
    connect: () => {},
    disconnect: () => {},
    authenticate,
    logout: socketLogout,
    spoof: () => {},
    unspoof: () => {},
    subscribe: () => {},
    unsubscribe: () => {},
    open: () => {},
    close: () => {},
    resync: () => {},
  } satisfies ApiWebsocket;
  store = createTestStore({ websocket });
});

afterEach(() => {
  happyDOM.setURL(originalURL);
  cleanup();
  fetchSpy.mockRestore();
  clearToken();
  useAppStore.setState(initialState);
  store.getState().queryClient?.clear();
});

test('verification-required signup succeeds without a token, hydration or websocket authentication', async () => {
  respond = () => Response.json({ token: null, user: { emailVerified: false } });
  expect(await store.getState().auth.signUp(method)).toEqual({
    status: 'verification-pending',
    email: method.email,
  });
  expect(requests.map((r) => r.path)).toEqual(['/api/auth/sign-up/email']);
  expect(fetchStoredTokenAndClearIfExpired()).toBeNull();
  expect(store.getState().auth.isAuthenticated).toBe(false);
  expect(authenticate).not.toHaveBeenCalled();
});

test('pending signup clears stale local identity without navigation or remote signout', async () => {
  const navigate = mock(() => {});
  setToken(token, new Date(Date.now() + 60_000));
  const { entity } = await buildUser();
  store.setState((state) => ({
    auth: { ...state.auth, user: entity.__serialize(), isAuthenticated: true, spaceUsers: {} },
    navigation: { ...state.navigation, navigate },
  }));
  store.getState().tenant.switchToUserContext();
  respond = () => Response.json({ token: null, user: { emailVerified: false } });
  await store.getState().auth.signUp(method);
  expect(store.getState().auth.user).toBeNull();
  expect(store.getState().auth.isAuthenticated).toBe(false);
  expect(store.getState().auth.spaceUsers).toBeNull();
  expect(store.getState().tenant.context).toEqual({ type: 'public' });
  expect(socketLogout).toHaveBeenCalledTimes(1);
  expect(navigate).not.toHaveBeenCalled();
  expect(requests).toHaveLength(1);
});

test.each([
  'signIn',
  'signUp',
] as const)('%s with a JWT hydrates the user with bearer auth', async (action) => {
  const { entity } = await buildUser({ email: method.email, emailVerified: true });
  const user = entity.__serialize();
  respond = (path) =>
    path === '/api/v1/me'
      ? Response.json({
          data: { ...user, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
        })
      : Response.json({ token, expiresAt, user });
  const result = await store.getState().auth[action](method);
  if (action === 'signUp') expect(result).toEqual({ status: 'authenticated' });
  expect(fetchStoredTokenAndClearIfExpired()).toBe(token);
  expect(requests.at(-1)).toEqual({ path: '/api/v1/me', authorization: `Bearer ${token}` });
  expect(store.getState().auth.user?.id).toBe(user.id);
  expect(store.getState().auth.isAuthenticated).toBe(true);
  expect(authenticate).toHaveBeenCalledWith(token);
});

test.each([
  'signIn',
  'signUp',
] as const)('%s errors do not hydrate or authenticate', async (action) => {
  respond = () => Response.json({ message: 'Email verification required' }, { status: 403 });
  await expect(store.getState().auth[action](method)).rejects.toThrow(
    'Email verification required',
  );
  expect(requests).toHaveLength(1);
  expect(fetchStoredTokenAndClearIfExpired()).toBeNull();
  expect(store.getState().auth.isAuthenticated).toBe(false);
  expect(authenticate).not.toHaveBeenCalled();
});

test('a malformed tokenless signup remains an error', async () => {
  respond = () => Response.json({ user: { emailVerified: true } });
  await expect(store.getState().auth.signUp(method)).rejects.toThrow('No token');
  expect(requests).toHaveLength(1);
  expect(fetchStoredTokenAndClearIfExpired()).toBeNull();
});

test('the OAuth callback exchanges its one-time token for the JWT, then hydrates and authenticates', async () => {
  const { entity } = await buildUser({ emailVerified: true });
  const user = entity.__serialize();
  respond = (path) =>
    path === '/api/v1/me'
      ? Response.json({
          data: { ...user, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
        })
      : Response.json({ token, expiresAt, user });
  await store.getState().auth.completeOAuthSignIn('one-time');
  expect(requests.map((r) => r.path)).toEqual(['/api/auth/one-time-token/verify', '/api/v1/me']);
  expect(fetchStoredTokenAndClearIfExpired()).toBe(token);
  expect(storedTokenExpiry()?.toISOString()).toBe(expiresAt);
  expect(store.getState().auth.user?.id).toBe(user.id);
  expect(authenticate).toHaveBeenCalledWith(token);
});

test('a sign-in answer without a JWT handoff stores nothing', async () => {
  respond = () => Response.json({ token, user: { id: 'u1' } });
  await expect(store.getState().auth.signIn(method)).rejects.toThrow('No token');
  expect(fetchStoredTokenAndClearIfExpired()).toBeNull();
});

test('logout drops the JWT locally and calls no server', async () => {
  setToken(token, new Date(Date.now() + 60_000));
  store.setState((state) => ({
    auth: { ...state.auth, isAuthenticated: true, organizations: {}, spaces: {}, spaceUsers: {} },
  }));
  store.getState().tenant.switchToUserContext();
  await store.getState().auth.logout();
  expect(requests).toEqual([]);
  expect(fetchStoredTokenAndClearIfExpired()).toBeNull();
  expect(socketLogout).toHaveBeenCalledTimes(1);
  expect(store.getState().auth.isAuthenticated).toBe(false);
  expect(store.getState().auth.spaceUsers).toBeNull();
  expect(store.getState().tenant.context).toEqual({ type: 'public' });
});

test.each([
  429, 500, 503,
] as const)('a %i from /me on page load keeps the user signed in, and the next page load retries', async (status) => {
  const { entity } = await buildUser({ emailVerified: true });
  const user = entity.__serialize();
  const { redirectToLoginUnlessAuthenticated } = createAuthGuards(() => store.getState());
  const { label } = HTTP_ERROR_MAP[status];
  setToken(token, new Date(Date.now() + 60_000));

  respond = () => Response.json({ error: label }, { status });
  await expect(redirectToLoginUnlessAuthenticated()).rejects.toEqual({ error: label });
  expect(fetchStoredTokenAndClearIfExpired()).toBe(token);

  respond = () =>
    Response.json({
      data: { ...user, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
    });
  await redirectToLoginUnlessAuthenticated();
  expect(store.getState().auth.user?.id).toBe(user.id);
});

test('an unreachable API on page load keeps the user signed in', async () => {
  setToken(token, new Date(Date.now() + 60_000));
  respond = () => {
    throw new TypeError('Failed to fetch');
  };
  await expect(store.getState().auth.initialize()).rejects.toThrow('Failed to fetch');
  expect(fetchStoredTokenAndClearIfExpired()).toBe(token);
});

test('a 401 from /me on page load signs the user out and sends them to login', async () => {
  const { redirectToLoginUnlessAuthenticated } = createAuthGuards(() => store.getState());
  setToken(token, new Date(Date.now() + 60_000));
  respond = () => Response.json({ error: HTTP_ERROR_MAP[401].label }, { status: 401 });
  await expect(redirectToLoginUnlessAuthenticated()).rejects.toMatchObject({
    options: { to: '/login' },
  });
  expect(fetchStoredTokenAndClearIfExpired()).toBeNull();
});

const renderFormAt = (path: string, form: ReactNode, client: QueryClient) => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => form }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
};

test('pending signup offers login and lets the user retry a failed request for a new link', async () => {
  const bodies: unknown[] = [];
  respond = (path, body) => {
    if (path === '/api/v1/authProvider')
      return jsonResponse<AuthProviderReadManyResponse>({ data: [] });
    bodies.push(JSON.parse(String(body)));
    if (path === '/api/auth/sign-up/email')
      return Response.json({ token: null, user: { emailVerified: false } });
    if (path !== '/api/auth/request-password-reset') throw new Error(path);
    if (bodies.length === 2) return Response.json({ message: 'Try again later' }, { status: 429 });
    return Response.json({ status: true });
  };
  const navigate = mock(() => {}),
    login = mock(() => {});
  useAppStore.setState({
    ...store.getState(),
    navigation: { ...store.getState().navigation, navigateKeepingSearchParams: navigate },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderFormAt('/', <SignUpForm onLoginClick={login} />, client);
  try {
    await waitFor(() => expect(view.getByLabelText('Name')).toBeDefined());
    fireEvent.change(view.getByLabelText('Name'), { target: { value: method.name } });
    fireEvent.change(view.getByLabelText('Email'), { target: { value: method.email } });
    fireEvent.change(view.getByLabelText('Password'), { target: { value: method.password } });
    fireEvent.click(view.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(view.getByRole('status').textContent).toContain(method.email));
    expect(view.getByText('Check your email')).toBeDefined();
    expect(view.getByRole('status').textContent).toContain('already verified');
    const callbackURL =
      'https://app.example.test/login?redirectTo=%2Fsettings%2Fprofile&from=verificationLink';
    expect(bodies).toEqual([expect.objectContaining({ callbackURL })]);
    const newLink = view.getByRole('button', { name: 'Send a new link' });
    fireEvent.click(newLink);
    await waitFor(() => expect(view.getByRole('alert')).toBeDefined());
    fireEvent.click(newLink);
    await waitFor(() => expect(view.getByText(/a new link is on its way/)).toBeDefined());
    expect(view.queryByRole('alert')).toBeNull();
    expect(bodies.slice(1)).toEqual(
      Array(2).fill({
        email: method.email,
        redirectTo: 'https://app.example.test/resetPassword',
      }),
    );
    expect(view.queryByLabelText('Password')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(requests.some((r) => r.path === '/api/v1/me')).toBe(false);
    fireEvent.click(view.getByRole('button', { name: 'Back to log in' }));
    expect(login).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    client.clear();
  }
});

const renderLoginFormAt = (path: string) => {
  const client = createAppQueryClient();
  store.getState().connectQueryClientToWebsocket(client);
  useAppStore.setState(store.getState());
  return renderFormAt(path, <LoginForm onForgotPasswordClick={() => {}} />, client);
};

const logIn = async (view: ReturnType<typeof render>) => {
  fireEvent.change(await view.findByLabelText('Email'), { target: { value: method.email } });
  fireEvent.change(view.getByLabelText('Password'), { target: { value: method.password } });
  fireEvent.click(view.getByRole('button', { name: 'Log In' }));
};

test('logging in before verifying offers a new link', async () => {
  respond = (path) => {
    if (path === '/api/v1/authProvider')
      return jsonResponse<AuthProviderReadManyResponse>({ data: [] });
    if (path === '/api/auth/sign-in/email')
      return Response.json(
        { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
        { status: 403 },
      );
    if (path !== '/api/auth/request-password-reset') throw new Error(path);
    return Response.json({ status: true });
  };
  const view = renderLoginFormAt('/login');
  await logIn(view);

  await waitFor(() => expect(view.getByRole('status').textContent).toContain(method.email));
  expect(view.queryByRole('alert')).toBeNull();
  fireEvent.click(view.getByRole('button', { name: 'Send a new link' }));
  await waitFor(() => expect(view.getByText(/a new link is on its way/)).toBeDefined());

  fireEvent.click(view.getByRole('button', { name: 'Back to log in' }));
  expect((view.getByLabelText('Email') as HTMLInputElement).value).toBe(method.email);
});

test.each([
  [
    'from=verificationLink&error=TOKEN_EXPIRED',
    'This verification link is invalid or has expired. If you can’t log in, choose “Forgot password?” and we’ll email you a link to choose your password.',
  ],
  [
    'error=account_not_linked',
    'You can’t log in that way yet. Choose “Forgot password?” and we’ll email you a link to choose your password. After that, both ways work.',
  ],
  ['error=access_denied', 'Log in failed. Please try again.access_denied'],
])('returning to login with %s says what went wrong', async (query, message) => {
  respond = () => jsonResponse<AuthProviderReadManyResponse>({ data: [] });
  const view = renderLoginFormAt(`/login?${query}`);

  expect((await view.findByRole('alert')).textContent).toBe(message);
  expect(view.queryByRole('status')).toBeNull();
});

test('logging in from an expired verification link never says the email is verified', async () => {
  respond = (path) => {
    if (path === '/api/v1/authProvider')
      return jsonResponse<AuthProviderReadManyResponse>({ data: [] });
    return Response.json(
      { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
      { status: 403 },
    );
  };
  const view = renderLoginFormAt('/login?from=verificationLink&error=TOKEN_EXPIRED');
  await logIn(view);
  await waitFor(() => expect(view.getByText('Verify your email')).toBeDefined());

  fireEvent.click(view.getByRole('button', { name: 'Back to log in' }));
  expect(view.queryByRole('status')).toBeNull();
});

test('a good verification link says the email is verified', async () => {
  respond = () => jsonResponse<AuthProviderReadManyResponse>({ data: [] });
  const view = renderLoginFormAt('/login?from=verificationLink');

  expect((await view.findByRole('status')).textContent).toContain('Your email is verified');
});

test('logging in does not ask for the sign-in methods again before two-factor is set up', async () => {
  const { entity } = await buildUser({ email: method.email, emailVerified: true });
  respond = (path) => {
    if (path === '/api/v1/authProvider')
      return jsonResponse<AuthProviderReadManyResponse>({ data: [] });
    if (path === '/api/auth/sign-in/email')
      return Response.json({ token, expiresAt, user: { id: entity.id } });
    return Response.json({
      data: {
        ...entity.__serialize(),
        organizations: [],
        organizationUsers: [],
        spaces: [],
        spaceUsers: [],
        twoFactorAction: 'enroll',
      },
    });
  };
  const view = renderLoginFormAt('/login');
  await logIn(view);

  await waitFor(() => expect(store.getState().auth.twoFactorAction).toBe('enroll'));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(requests.filter((r) => r.path === '/api/v1/authProvider')).toHaveLength(1);
});

test('the logout menu signs out on this device without a server call', async () => {
  setToken(token, new Date(Date.now() + 60_000));
  useAppStore.setState(store.getState());
  const view = render(<UserMenu />);
  fireEvent.click(view.getByRole('button'));
  await waitFor(() => expect(view.getByRole('menuitem', { name: 'Log out' })).toBeDefined());
  fireEvent.click(view.getByRole('menuitem', { name: 'Log out' }));
  await waitFor(() => expect(fetchStoredTokenAndClearIfExpired()).toBeNull());
  expect(socketLogout).toHaveBeenCalledTimes(1);
  expect(requests).toEqual([]);
});

test('logout and setSpoof clear authenticated queries while keeping master data and public queries', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  store.getState().connectQueryClientToWebsocket(client);

  const privateKey = [{ _id: 'organizationReadProtected', path: { id: 'org-1' } }];
  const ownerScopedAuthProviderKey = organizationReadAuthProviderQueryKey({
    path: { id: 'org-1' },
  });
  const masterKey = contactInfoQueryKey();
  const publicMetaKey = ['custom-public'];

  const seedCache = () => {
    client.setQueryData(privateKey, { secret: true });
    client.setQueryData(ownerScopedAuthProviderKey, [{ id: 'ap-disabled', enabled: false }]);
    client
      .getQueryCache()
      .build(client, { queryKey: masterKey, meta: MASTER_DATA_QUERIES.contact.meta });
    client.setQueryData(masterKey, { catalog: true });
    client.getQueryCache().build(client, { queryKey: publicMetaKey, meta: { public: true } });
    client.setQueryData(publicMetaKey, { banner: 'ok' });
    store
      .getState()
      .editors.emailTemplate.open(
        { ownerId: 'org-1', id: EDITOR_DRAFT },
        { subject: 'Draft', mjml: '' },
      );
  };

  seedCache();
  await store.getState().auth.logout();
  expect(client.getQueryData(privateKey)).toBeUndefined();
  expect(client.getQueryData(ownerScopedAuthProviderKey)).toBeUndefined();
  expect(client.getQueryData(masterKey)).toEqual({ catalog: true });
  expect(client.getQueryData(publicMetaKey)).toEqual({ banner: 'ok' });
  expect(Object.keys(store.getState().editors.emailTemplate.records)).toHaveLength(0);

  const { entity } = await buildUser({ email: 'target@example.test', emailVerified: true });
  const targetUser = entity.__serialize();
  setToken(token, new Date(Date.now() + 60_000));
  respond = () =>
    Response.json({
      data: { ...targetUser, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
    });

  seedCache();
  await store.getState().auth.setSpoof(targetUser.email);
  expect(client.getQueryData(privateKey)).toBeUndefined();
  expect(client.getQueryData(ownerScopedAuthProviderKey)).toBeUndefined();
  expect(client.getQueryData(masterKey)).toEqual({ catalog: true });
  expect(client.getQueryData(publicMetaKey)).toEqual({ banner: 'ok' });
  expect(Object.keys(store.getState().editors.emailTemplate.records)).toHaveLength(0);
});

test('setSpoof preserves drafts on failure and clears drafts opened while /me is in flight', async () => {
  const { entity: adminEntity } = await buildUser({
    email: 'admin@example.test',
    emailVerified: true,
    platformRole: 'superadmin',
  });
  const { entity: targetEntity } = await buildUser({
    email: 'victim@example.test',
    emailVerified: true,
  });
  const adminUser = adminEntity.__serialize();
  const targetUser = targetEntity.__serialize();
  setToken(token, new Date(Date.now() + 60_000));
  respond = () =>
    Response.json({
      data: { ...adminUser, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
    });
  await store.getState().auth.refreshMe();

  const draftKey = { ownerId: adminUser.id, id: EDITOR_DRAFT } as const;
  store.getState().editors.emailTemplate.open(draftKey, { subject: 'Unsaved', mjml: '' });

  // Failed spoof leaves spoofUserEmail and editor drafts intact
  respond = () => Response.json({ message: 'Not found' }, { status: 404 });
  await expect(store.getState().auth.setSpoof('missing@example.test')).rejects.toThrow();
  expect(store.getState().auth.spoofUserEmail).toBeNull();
  expect(Object.keys(store.getState().editors.emailTemplate.records)).toHaveLength(1);

  // In-flight spoof clears drafts even if an already-mounted editor reopens one before /me resolves
  const deferred = Promise.withResolvers<Response>();
  respond = () => deferred.promise;
  const spoofPromise = store.getState().auth.setSpoof(targetUser.email);
  store.getState().editors.emailTemplate.update(draftKey, { subject: 'Typed during spoof' });
  deferred.resolve(
    Response.json({
      data: { ...targetUser, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
    }),
  );
  await spoofPromise;
  expect(store.getState().auth.user?.id).toBe(targetUser.id);
  expect(store.getState().auth.spoofUserEmail).toBe(targetUser.email);
  expect(Object.keys(store.getState().editors.emailTemplate.records)).toHaveLength(0);
});

test('refreshMe clears drafts atomically on user switch and prunes revoked owners on same-user refresh', async () => {
  const { entity: userAEntity } = await buildUser({
    email: 'user-a@example.test',
    emailVerified: true,
  });
  const { entity: userBEntity } = await buildUser({
    email: 'user-b@example.test',
    emailVerified: true,
  });
  const userA = userAEntity.__serialize();
  const userB = userBEntity.__serialize();
  const organizationAId = '01950000-0000-7000-8000-000000000101';
  const organizationBId = '01950000-0000-7000-8000-000000000102';
  setToken(token, new Date(Date.now() + 60_000));

  respond = () =>
    Response.json({
      data: {
        ...userA,
        organizations: [
          { id: organizationAId, name: 'Org A', slug: 'org-a' },
          { id: organizationBId, name: 'Org B', slug: 'org-b' },
        ],
        organizationUsers: [],
        spaces: [],
        spaceUsers: [],
      },
    });
  await store.getState().auth.refreshMe();

  const orgADraft = { ownerId: organizationAId, id: EDITOR_DRAFT } as const;
  const orgBDraft = { ownerId: organizationBId, id: EDITOR_DRAFT } as const;
  store.getState().editors.emailTemplate.open(orgADraft, { subject: 'Org A', mjml: '' });
  store.getState().editors.emailTemplate.open(orgBDraft, { subject: 'Org B', mjml: '' });

  // Same-user refresh drops org A membership -> prunes org A draft, keeps org B draft
  respond = () =>
    Response.json({
      data: {
        ...userA,
        organizations: [{ id: organizationBId, name: 'Org B', slug: 'org-b' }],
        organizationUsers: [],
        spaces: [],
        spaceUsers: [],
      },
    });
  await store.getState().auth.refreshMe();
  expect(Object.keys(store.getState().editors.emailTemplate.records)).toHaveLength(1);
  expect(Object.values(store.getState().editors.emailTemplate.records)[0]?.key.ownerId).toBe(
    organizationBId,
  );

  // User switch clears editors atomically before installPermissionsForUser runs
  let editorCountDuringPermissionInstall = -1;
  const originalInstall = store.getState().permissions.installPermissionsForUser;
  store.setState((state) => ({
    permissions: {
      ...state.permissions,
      installPermissionsForUser: async (me) => {
        editorCountDuringPermissionInstall = Object.keys(
          store.getState().editors.emailTemplate.records,
        ).length;
        await originalInstall(me);
      },
    },
  }));
  respond = () =>
    Response.json({
      data: { ...userB, organizations: [], organizationUsers: [], spaces: [], spaceUsers: [] },
    });
  await store.getState().auth.refreshMe();
  expect(editorCountDuringPermissionInstall).toBe(0);
});
