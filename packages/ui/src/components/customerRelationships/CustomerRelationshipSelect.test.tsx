/**
 * @atlas
 * @kind test
 * @partOf primitive:ui, feature:customer
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildOrganization, buildSpace, buildUser } from '@template/db/test';
import { CustomerRelationshipSelect } from '@template/ui/components/customerRelationships/CustomerRelationshipSelect';
import type { BatchEntryResponse } from '@template/ui/lib/batch/fetchBatchResults';
import type { CustomerRelationshipRow } from '@template/ui/lib/customerRelationshipContextQueries';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';

const initialState = useAppStore.getState();

let ada: CustomerRelationshipRow;
let globex: CustomerRelationshipRow;
let globexShop: CustomerRelationshipRow;
let organizationId: string;
let spaceId: string;
let client: QueryClient;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let listRequests: URL[];
let batchedPaths: string[][];
let answerList: (url: URL) => Response;
let answerRead: (row: CustomerRelationshipRow | undefined) => BatchEntryResponse;

const found = (row: CustomerRelationshipRow | undefined): BatchEntryResponse => ({
  status: 200,
  body: { data: row },
});
const refused: BatchEntryResponse = {
  status: 403,
  body: { error: 'PERMISSION_DENIED', message: 'Access denied' },
};
const rateLimited: BatchEntryResponse = {
  status: 429,
  body: { error: 'RATE_LIMITED', message: 'Too many requests' },
};

const setContext = (context: TenantContext) =>
  useAppStore.setState((state) => ({ tenant: { ...state.tenant, context } }));

type SelectProps = ComponentProps<typeof CustomerRelationshipSelect>;

const renderSelect = (props: SelectProps) =>
  render(
    <QueryClientProvider client={client}>
      <CustomerRelationshipSelect aria-label="Customer" {...props} />
    </QueryClientProvider>,
  );

const trigger = () => screen.getByRole('combobox', { name: 'Customer' });
const openPopover = async () => {
  fireEvent.click(trigger());
  return waitFor(() => screen.getByPlaceholderText('Search by name or email…'));
};

beforeEach(async () => {
  const { entity: user } = await buildUser({ name: 'Ada Moreno', email: 'ada@moreno.test' });
  const { entity: organization } = await buildOrganization({ name: 'Globex' });
  const { entity: space } = await buildSpace({ name: 'Shop' }, { organization });
  const customerOrganization = organization.__serialize();
  ada = { id: Bun.randomUUIDv7(), customerUser: user.__serialize() };
  globex = { id: Bun.randomUUIDv7(), customerOrganization };
  globexShop = {
    id: Bun.randomUUIDv7(),
    customerSpace: { ...space.__serialize(), organization: customerOrganization },
  };
  organizationId = organization.id;
  spaceId = space.id;

  setContext({ type: 'organization', organization: { id: organizationId } } as TenantContext);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, throwOnError: true } } });
  listRequests = [];
  batchedPaths = [];
  answerRead = found;
  answerList = () =>
    jsonResponse<object>(paginatedBody([globexShop, ada, globex], { pageSize: 20 }));

  const intercept = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.pathname === '/api/v1/batch/execute') {
      const { requests } = (await request.json()) as { requests: { path: string }[][] };
      const paths = (requests[0] ?? []).map(({ path }) => path);
      batchedPaths.push(paths);
      return batchExecuteResponse(
        paths.map((path) =>
          answerRead([ada, globex, globexShop].find(({ id }) => path.endsWith(`/${id}`))),
        ),
      );
    }
    listRequests.push(url);
    return answerList(url);
  };
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    Object.assign(intercept, { preconnect: fetch.preconnect }),
  );
});

afterEach(() => {
  cleanup();
  fetchSpy.mockRestore();
  useAppStore.setState(initialState);
  client.clear();
});

describe('CustomerRelationshipSelect', () => {
  it('lists people, organizations and spaces in that order and gives back the relationship id', async () => {
    const onChange = mock((_value: string) => {});
    renderSelect({ side: 'customer', value: '', onChange });
    await openPopover();
    await waitFor(() => screen.getByText('Ada Moreno · ada@moreno.test'));

    expect(screen.getAllByRole('group').map((group) => group.textContent)).toEqual([
      'PeopleAda Moreno · ada@moreno.test',
      'OrganizationsGlobex',
      'SpacesShop · Globex',
    ]);
    fireEvent.click(screen.getByText('Globex'));
    expect(onChange).toHaveBeenCalledWith(globex.id);
  });

  it("reads the side it is given, from the current context's own list", async () => {
    renderSelect({ side: 'customer', value: '', onChange: () => {} });
    await waitFor(() => expect(listRequests).toHaveLength(1));
    cleanup();
    setContext({
      type: 'space',
      organization: { id: organizationId },
      space: { id: spaceId },
    } as TenantContext);
    renderSelect({ side: 'provider', value: '', onChange: () => {} });
    await waitFor(() => expect(listRequests).toHaveLength(2));

    expect(listRequests.map(({ pathname }) => pathname)).toEqual([
      `/api/v1/organization/${organizationId}/customers`,
      `/api/v1/space/${spaceId}/providers`,
    ]);
  });

  it('asks the API for what is typed and says when more match than are shown', async () => {
    answerList = (url) =>
      url.searchParams.get('search') === 'glob'
        ? jsonResponse<object>(paginatedBody([globex], { pageSize: 20 }))
        : jsonResponse<object>(paginatedBody([ada], { pageSize: 20, total: 143 }));
    renderSelect({ side: 'customer', value: globexShop.id, onChange: () => {} });
    const search = await openPopover();
    await waitFor(() => screen.getByText('Showing 1 of 143. Search to find others.'));
    await waitFor(() => screen.getByRole('option', { name: 'Shop · Globex' }));

    fireEvent.change(search, { target: { value: 'glob' } });
    await waitFor(() => screen.getByRole('option', { name: 'Globex' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Globex']);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(trigger().textContent).toBe('Shop · Globex');
  });

  it('says the list could not be loaded instead of saying nobody was found', async () => {
    answerList = () => jsonResponse<object>({ message: 'Server unavailable' }, 500);
    renderSelect({ side: 'customer', value: '', onChange: () => {} });
    await openPopover();
    await waitFor(() => screen.getByText('Could not load customers. Server unavailable'));
    expect(screen.queryByText('No customers found.')).toBeNull();
  });

  it('labels selected values outside the list with one batch, and reads none while searching', async () => {
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20, total: 3 }));
    renderSelect({
      side: 'customer',
      multiple: true,
      value: [globex.id, globexShop.id],
      onChange: () => {},
    });
    await waitFor(() => expect(trigger().textContent).toBe('Globex, Shop · Globex'));

    answerList = () => jsonResponse<object>(paginatedBody([], { pageSize: 20 }));
    fireEvent.change(await openPopover(), { target: { value: 'zzz' } });
    await waitFor(() => screen.getByText('No customers found.'));
    expect(trigger().textContent).toBe('Globex, Shop · Globex');
    expect(batchedPaths).toEqual([
      [globex, globexShop].map(({ id }) => `/api/v1/customerRelationship/${id}`),
    ]);
  });

  it('keeps refused values as unavailable customers that can be deselected one at a time', async () => {
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20 }));
    answerRead = () => refused;
    const onChange = mock((_value: string[]) => {});
    const props = { side: 'customer', multiple: true, onChange } as const;
    const select = (value: string[]) => (
      <QueryClientProvider client={client}>
        <CustomerRelationshipSelect aria-label="Customer" {...props} value={value} />
      </QueryClientProvider>
    );
    const { rerender } = render(select([ada.id, globex.id, globexShop.id]));
    await openPopover();
    await waitFor(() =>
      expect(screen.getAllByRole('option', { name: 'Unavailable customer' })).toHaveLength(2),
    );
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('option', { name: 'Unavailable customer' })[1] as Element);
    expect(onChange).toHaveBeenCalledWith([ada.id, globex.id]);

    rerender(select([ada.id, globex.id]));
    expect(screen.getAllByRole('option', { name: 'Unavailable customer' })).toHaveLength(1);
    await waitFor(() => expect(batchedPaths).toHaveLength(2));
    expect(screen.getAllByRole('option', { name: 'Unavailable customer' })).toHaveLength(1);
  });

  it('reports a label that failed to load instead of calling the customer unavailable', async () => {
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20 }));
    answerRead = () => rateLimited;
    renderSelect({ side: 'customer', value: globex.id, onChange: () => {} });
    await waitFor(() => expect(trigger().textContent).toBe('Could not load customer'));
    await openPopover();
    await waitFor(() => screen.getByText('Could not load customers. Too many requests'));
    expect(screen.queryByText('Unavailable customer')).toBeNull();
  });
});
