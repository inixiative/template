/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { expect, test } from 'bun:test';
import { organizationUserDelete } from '@template/sdk';
import { Toaster } from '@template/ui/components/utility/Toaster';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { toast } from '@template/ui/lib/toast';
import { useAppStore } from '@template/ui/store';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInOrganization } from '@template/ui/test/buildActorInOrganization';
import { withPage } from '@template/ui/test/withPage';
import { screen } from '@testing-library/react';

test('wrong membership ID fails even if the component handles the rejected request', async () => {
  const actor = await buildActorInOrganization();
  const member = await actor.buildOrganizationMember('Example');
  const options = {
    actor,
    path: '/users/members',
    routes: {
      [`DELETE /api/v1/organizationUser/${member.organizationUser.id}`]: () =>
        new Response(null, { status: 204 }),
    },
  };
  await expect(
    withPage(<p>Test page</p>, options, async () => {
      await screen.findByText('Test page');
      await apiMutation(organizationUserDelete<true>)({ path: { id: member.id } }).catch(
        () => undefined,
      );
    }),
  ).rejects.toThrow('Unexpected request DELETE');
});

test('failure restores globals and a new tenant starts with fresh permissions, history and cache', async () => {
  const previous = useAppStore.getState();
  const url = window.location.href;
  const originalFetch = globalThis.fetch;
  const originalRouter = Reflect.get(window, '__TSR_ROUTER__');
  const actor = await buildActorInOrganization('owner');
  const viewer = await buildActorInOrganization('viewer');
  await expect(
    withPage(
      <p>First</p>,
      { actor, path: `/users/members?page=2&org=${actor.organizationId}`, routes: {} },
      async ({ queryClient }) => {
        await screen.findByText('First');
        expect(useAppStore.getState().auth.user?.id).toBe(actor.me.id);
        expect(window.location.search).toContain('page=2');
        queryClient.setQueryData(['members'], actor.me);
        localStorage.setItem('example', 'first');
        sessionStorage.setItem('example', 'first');
        throw new Error('Intentional failure');
      },
    ),
  ).rejects.toThrow('Intentional failure');
  expect(globalThis.fetch).toBe(originalFetch);
  expect(Reflect.get(window, '__TSR_ROUTER__')).toBe(originalRouter);
  expect(window.location.href).toBe(url);
  expect(useAppStore.getState()).toBe(previous);
  await withPage(
    <p>Second</p>,
    { actor: viewer, path: `/users/members?org=${viewer.organizationId}`, routes: {} },
    async ({ queryClient }) => {
      await screen.findByText('Second');
      expect(screen.queryByText('First')).toBeNull();
      expect(window.location.search).toBe(`?org=${viewer.organizationId}`);
      expect(localStorage.getItem('example')).toBeNull();
      expect(sessionStorage.getItem('example')).toBeNull();
      expect(queryClient.getQueryData(['members'])).toBeUndefined();
      const { tenant, auth, permissions } = useAppStore.getState();
      expect(tenant.context.organization?.id).toBe(viewer.organizationId);
      expect(auth.user?.id).toBe(viewer.me.id);
      expect(auth.organizationUsers?.[actor.organizationId]).toBeUndefined();
      expect(permissions.permix).not.toBe(previous.permissions.permix);
    },
  );
});

test('a second scenario names the one still open', async () => {
  const actor = await buildActorInOrganization();
  await withPage(<p>First</p>, { actor, path: '/first', routes: {} }, async () => {
    await expect(
      withPage(<p>Second</p>, { actor, path: '/second', routes: {} }, async () => {}),
    ).rejects.toThrow('The page scenario at /first is still open');
  });
});

test('a failed assertion is reported first when a request also never settles', async () => {
  const actor = await buildActorInOrganization();
  const endpoint = new URL('/hanging', import.meta.env.VITE_API_URL || 'http://localhost:8000');
  const failure = await withPage(
    <p>Hanging</p>,
    { actor, path: '/', routes: { 'GET /hanging': () => new Promise<Response>(() => {}) } },
    async () => {
      void fetch(endpoint);
      throw new Error('Failed assertion');
    },
  ).catch((error: AggregateError) => error.errors.map(({ message }) => message.split('\n')[0]));
  expect(failure).toEqual(['Failed assertion', 'A page request did not settle']);
});

test('a page that crashes while rendering fails even if nothing looks for it', async () => {
  const actor = await buildActor();
  const Crashing = () => {
    throw new Error('Crashed while rendering');
  };
  await expect(
    withPage(<Crashing />, { actor, path: '/', routes: {} }, async () => {
      expect(screen.queryByText('Old token')).toBeNull();
    }),
  ).rejects.toThrow('Crashed while rendering');
});

test('a delayed handler failure still fails the scenario after query cancellation', async () => {
  const actor = await buildActorInOrganization();
  const endpoint = new URL('/delayed', import.meta.env.VITE_API_URL || 'http://localhost:8000');
  await expect(
    withPage(
      <p>Delayed</p>,
      {
        actor,
        path: '/',
        routes: {
          'GET /delayed': async () => {
            await Bun.sleep(15);
            throw new Error('Delayed handler failed');
          },
        },
      },
      async ({ queryClient }) => {
        void queryClient
          .fetchQuery({
            queryKey: ['delayed'],
            queryFn: () => fetch(endpoint).catch(() => null),
          })
          .catch(() => undefined);
      },
    ),
  ).rejects.toThrow('Delayed handler failed');
});

test('a toast raised in one scenario does not show in the next', async () => {
  const options = { actor: await buildActor(), path: '/', routes: {} };
  await withPage(<p>First</p>, options, async () => {
    toast.error('Raised first');
  });
  await withPage(<Toaster />, options, async () => {
    toast.error('Raised second');
    await screen.findByText('Raised second');
    expect(screen.queryByText('Raised first')).toBeNull();
  });
});
