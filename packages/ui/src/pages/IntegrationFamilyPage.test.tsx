/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildIntegration, buildIntegrationFamily, buildUser } from '@template/db/test';
import { IntegrationFamilyPage } from '@template/ui/pages/IntegrationFamilyPage';
import { useAppStore } from '@template/ui/store';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';

const initialState = useAppStore.getState();

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let familyResponse: Response;
let settingListRequests: string[];

const renderPage = (integrationFamilyId: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <IntegrationFamilyPage integrationFamilyId={integrationFamilyId} />
    </QueryClientProvider>,
  );

const storedFamily = async () => {
  const { entity: owner } = await buildUser();
  const { entity: integrationFamily } = await buildIntegrationFamily({
    integrationFamily: 'github',
    ownerModel: 'User',
    userId: owner.id,
  });
  const member = async (name: string) =>
    (
      await buildIntegration({
        name,
        provider: 'githubUser',
        ownerModel: 'User',
        userId: owner.id,
        integrationFamilyId: integrationFamily.id,
      })
    ).entity.__serialize();
  return {
    ...integrationFamily.__serialize(),
    integrations: [await member('Me'), await member('Me at work')],
    providers: ['githubOrganization', 'githubUser'],
  };
};

beforeEach(() => {
  settingListRequests = [];
  familyResponse = Response.json({ message: 'Not found' }, { status: 404 });
  const intercept = async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    if (path === '/api/v1/setting/info')
      return Response.json({
        data: {
          guide: {},
          types: { trees: { IntegrationFamily: { __read: 'read', __manage: 'manage' } } },
        },
      });
    if (path.endsWith('/settings')) {
      settingListRequests.push(path);
      return Response.json({ data: [] });
    }
    if (path.startsWith('/api/v1/integrationFamily/')) return familyResponse.clone();
    return Response.json({ message: 'Unexpected request' }, { status: 400 });
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
});

afterEach(() => {
  cleanup();
  fetchSpy.mockRestore();
  useAppStore.setState(initialState, true);
});

describe('IntegrationFamilyPage', () => {
  it("shows the family's products: connected ones in colour with a count past one, the rest greyed", async () => {
    const family = await storedFamily();
    familyResponse = Response.json({ data: family });
    renderPage(family.id);

    await waitFor(() => expect(screen.getByText('Github')).toBeTruthy());
    const products = within(screen.getByRole('list', { name: 'Products in this family' }));
    const githubUser = screen.getByTestId('integration-family-product-githubUser');
    const githubOrganization = screen.getByTestId('integration-family-product-githubOrganization');
    expect(products.getAllByRole('listitem')).toHaveLength(2);
    expect(githubUser.dataset.active).toBe('true');
    expect(within(githubUser).getByText('2')).toBeTruthy();
    expect(githubOrganization.dataset.active).toBe('false');
    expect(githubOrganization.textContent).toBe('');
  });

  it("renders the family's own setting tree, not a member's", async () => {
    const family = await storedFamily();
    familyResponse = Response.json({ data: family });
    renderPage(family.id);

    await waitFor(() => expect(screen.getByText('Family settings')).toBeTruthy());
    expect(settingListRequests.every((path) => path.startsWith('/api/v1/integrationFamily/'))).toBe(
      true,
    );
  });

  it('says so when the family cannot be loaded', async () => {
    renderPage('0195f7a2-0000-7000-8000-00000000f001');
    await waitFor(() => expect(screen.getByText('Integration family not found')).toBeTruthy());
  });
});
