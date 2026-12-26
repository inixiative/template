/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses primitive:sdk, primitive:testFactories
 */
import { expect, test } from 'bun:test';
import type { MeReadLensEmailTemplateResponse } from '@template/sdk';
import { useEmailTemplateLens } from '@template/ui/hooks/email/useEmailTemplateLens';
import { useAppStore } from '@template/ui/store';
import { buildActor } from '@template/ui/test/buildActor';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { withPage } from '@template/ui/test/withPage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';

const response = (label: string) =>
  jsonResponse<MeReadLensEmailTemplateResponse>({
    data: {
      source: {
        mapName: 'email',
        model: 'Email',
        maps: {
          email: {
            models: {
              Email: { fields: { recipient: { kind: 'object', type: 'User' } } },
              User: { fields: { name: { kind: 'scalar', type: 'String' } } },
            },
          },
        },
      },
      decoration: { facets: [], labels: { paths: { recipient: { label } } } },
      sourceValues: [],
    },
  });

const Lens = () => {
  const context = useAppStore((state) => state.tenant.context);
  const [id, setId] = useState('first');
  const { surface, failed } = useEmailTemplateLens(context, { id, slug: 'welcome', locale: 'fr' });
  const label = surface?.decoration.labels?.paths?.recipient?.label;
  const status = failed ? 'Unavailable' : 'Loading';
  return (
    <>
      <button type="button" onClick={() => setId('second')}>
        Switch template
      </button>
      <output>{surface ? `${surface.source.model} · ${label}` : status}</output>
    </>
  );
};

test('the same inherited template uses the selected owner and ignores a late organization response', async () => {
  const actor = await buildActorInSpace({ organization: 'owner', space: 'owner' });
  const delayed = Promise.withResolvers<Response>();
  const requests: string[] = [];
  await withPage(
    <Lens />,
    {
      actor,
      path: `/?org=${actor.organizationId}`,
      routes: {
        [`GET /api/v1/organization/${actor.organizationId}/emailTemplate/readLens`]: (_, url) => {
          requests.push(url.search);
          return delayed.promise;
        },
        [`GET /api/v1/space/${actor.spaceId}/emailTemplate/readLens`]: (_, url) => {
          requests.push(url.search);
          return response('Space');
        },
      },
    },
    async ({ queryClient }) => {
      try {
        await waitFor(() => expect(requests).toHaveLength(1));
        act(() => {
          useAppStore.getState().tenant.switchToSpaceContext(actor.spaceId);
        });
        await screen.findByText('Email · Space');
        expect(requests.map((search) => Object.fromEntries(new URLSearchParams(search)))).toEqual([
          { slug: 'welcome', locale: 'fr' },
          { slug: 'welcome', locale: 'fr' },
        ]);
      } finally {
        delayed.resolve(response('Organization'));
      }
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      expect(screen.getByText('Email · Space')).toBeTruthy();
    },
  );
});

test('a denied refresh hides the previously allowed surface while checking and after failure', async () => {
  const actor = await buildActor();
  const refresh = Promise.withResolvers<Response>();
  let calls = 0;
  await withPage(
    <Lens />,
    {
      actor,
      path: '/',
      routes: {
        'GET /api/v1/me/emailTemplate/readLens': () =>
          ++calls === 1 ? response('Personal') : refresh.promise,
      },
    },
    async ({ queryClient }) => {
      await screen.findByText('Email · Personal');
      const pending = queryClient.invalidateQueries();
      try {
        await screen.findByText('Loading');
        expect(screen.queryByText('Email · Personal')).toBeNull();
      } finally {
        refresh.resolve(Response.json({ message: 'Sensitive field name' }, { status: 403 }));
      }
      await pending;
      await screen.findByText('Unavailable');
      expect(screen.queryByText('Email · Personal')).toBeNull();
      expect(screen.queryByText(/Sensitive field/)).toBeNull();
    },
  );
});

test('switching the template, actor or spoof identity reads a new personal lens', async () => {
  const actor = await buildActor();
  const next = await buildActor();
  const identities: (string | null)[] = [];
  await withPage(
    <Lens />,
    {
      actor,
      path: '/',
      routes: {
        'GET /api/v1/me/emailTemplate/readLens': (request) => {
          identities.push(request.headers.get('x-spoof-user-email'));
          return response(`Read ${identities.length}`);
        },
      },
    },
    async () => {
      await screen.findByText('Email · Read 1');
      fireEvent.click(screen.getByText('Switch template'));
      await screen.findByText('Email · Read 2');
      act(() =>
        useAppStore.setState((state) => ({
          auth: { ...state.auth, user: next.me },
        })),
      );
      await screen.findByText('Email · Read 3');
      act(() =>
        useAppStore.setState((state) => ({
          auth: { ...state.auth, spoofUserEmail: 'other@example.test' },
        })),
      );
      await screen.findByText('Email · Read 4');
      expect(identities).toEqual([null, null, null, 'other@example.test']);
    },
  );
});
