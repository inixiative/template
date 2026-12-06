/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildIntegrationFamily, buildUser } from '@template/db/test';
import { IntegrationFamiliesPage } from '@template/ui/pages/IntegrationFamiliesPage';
import { useAppStore } from '@template/ui/store';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const initialState = useAppStore.getState();

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let storedFamilies: Record<string, unknown>[];
let createdFamilies: unknown[];
let owner: Awaited<ReturnType<typeof buildUser>>['entity'];

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <IntegrationFamiliesPage />
    </QueryClientProvider>,
  );

beforeEach(async () => {
  owner = (await buildUser()).entity;
  storedFamilies = [];
  createdFamilies = [];
  const intercept = async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    if (path === '/api/v1/me/integrationFamilies' && request.method === 'POST') {
      const body = (await request.json()) as { key: 'google' | 'github'; name: string };
      createdFamilies.push(body);
      const { entity } = await buildIntegrationFamily({
        ...body,
        ownerModel: 'User',
        userId: owner.id,
      });
      storedFamilies = [...storedFamilies, entity.__serialize()];
      return Response.json({ data: entity.__serialize() }, { status: 201 });
    }
    if (path === '/api/v1/me/integrationFamilies')
      return Response.json({
        data: storedFamilies,
        pagination: { page: 1, pageSize: 1000, total: storedFamilies.length, totalPages: 1 },
      });
    return Response.json({ message: 'Unexpected request' }, { status: 400 });
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
  useAppStore.setState((state) => ({
    auth: { ...state.auth, user: owner.__serialize(), isAuthenticated: true },
    tenant: { ...state.tenant, context: { type: 'user' } },
    permissions: { ...state.permissions, check: () => true },
  }));
});

afterEach(() => {
  cleanup();
  fetchSpy.mockRestore();
  useAppStore.setState(initialState, true);
});

describe('IntegrationFamiliesPage', () => {
  it('lists the owner’s families, several of one key, each opening its page', async () => {
    const navigateKeepingSearchParams = spyOn(
      useAppStore.getState().navigation,
      'navigateKeepingSearchParams',
    );
    for (const key of ['github', 'github'] as const)
      storedFamilies.push(
        (
          await buildIntegrationFamily({ key, ownerModel: 'User', userId: owner.id })
        ).entity.__serialize(),
      );
    renderPage();

    const section = within(await screen.findByRole('region', { name: 'Your families' }));
    await waitFor(() => expect(section.getAllByRole('listitem')).toHaveLength(2));
    fireEvent.click(section.getAllByRole('button', { name: 'Open' })[1] as HTMLElement);
    expect(navigateKeepingSearchParams).toHaveBeenCalledWith(
      `/settings/integrations/families/${(storedFamilies[1] as { id: string }).id}`,
      'context',
    );
  });

  it('sets up a family of the chosen key', async () => {
    renderPage();
    await screen.findByText('No families set up yet.');

    fireEvent.change(screen.getByLabelText('Family'), { target: { value: 'github' } });
    expect(screen.getByRole('button', { name: 'Set up family' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Acme org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set up family' }));
    await waitFor(() => expect(createdFamilies).toEqual([{ key: 'github', name: 'Acme org' }]));
    expect(await screen.findByText('Acme org (GitHub)')).toBeTruthy();
  });
});
