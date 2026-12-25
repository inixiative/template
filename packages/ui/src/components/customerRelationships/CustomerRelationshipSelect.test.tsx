/**
 * @atlas
 * @kind test
 * @partOf primitive:ui, feature:customer
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { buildOrganization, buildSpace, buildUser } from '@template/db/test';
import type { ErrorLabel } from '@template/shared/errors';
import { CustomerRelationshipSelect } from '@template/ui/components/customerRelationships/CustomerRelationshipSelect';
import type { BatchEntryResponse } from '@template/ui/lib/batch/fetchBatchResults';
import type { CustomerRelationshipRow } from '@template/ui/lib/customerRelationshipContextQueries';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ComponentProps, useState } from 'react';

const initialState = useAppStore.getState();

let ada: CustomerRelationshipRow;
let globex: CustomerRelationshipRow;
let globexShop: CustomerRelationshipRow;
let deleted: CustomerRelationshipRow;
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
const failedWith = (status: number, error: ErrorLabel): BatchEntryResponse => ({
  status,
  body: { error, message: 'Failed' },
});

const setContext = (context: TenantContext) =>
  useAppStore.setState((state) => ({ tenant: { ...state.tenant, context } }));

type SelectProps = ComponentProps<typeof CustomerRelationshipSelect>;

const renderSelect = (props: SelectProps) =>
  render(
    <QueryClientProvider client={client}>
      <CustomerRelationshipSelect aria-label="Customer" {...props} />
    </QueryClientProvider>,
  );

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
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
  deleted = { id: Bun.randomUUIDv7(), customerUser: null };
  organizationId = organization.id;
  spaceId = space.id;

  setContext({ type: 'organization', organization: { id: organizationId } } as TenantContext);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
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
    renderSelect({ party: 'customer', value: '', onChange });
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

  it("reads the party it is given, from the current context's own list, once it is opened", async () => {
    renderSelect({ party: 'customer', value: '', onChange: () => {} });
    await settle();
    expect(listRequests).toHaveLength(0);
    await openPopover();
    await waitFor(() => expect(listRequests).toHaveLength(1));
    cleanup();
    setContext({
      type: 'space',
      organization: { id: organizationId },
      space: { id: spaceId },
    } as TenantContext);
    renderSelect({ party: 'provider', value: '', onChange: () => {} });
    await openPopover();
    await waitFor(() => expect(listRequests).toHaveLength(2));

    expect(listRequests.map(({ pathname }) => pathname)).toEqual([
      `/api/v1/organization/${organizationId}/customers`,
      `/api/v1/space/${spaceId}/providers`,
    ]);
  });

  it('asks the API for what is typed and says when more match than are shown', async () => {
    answerList = (url) =>
      url.searchParams.get('search') === 'glob'
        ? jsonResponse<object>(paginatedBody([globex, deleted], { pageSize: 20 }))
        : jsonResponse<object>(paginatedBody([ada], { pageSize: 20, total: 143 }));
    renderSelect({
      party: 'customer',
      multiple: true,
      value: [globexShop.id],
      onChange: () => {},
    });
    const search = await openPopover();
    await waitFor(() => screen.getByText('Showing 1 of 143. Search to find others.'));
    await waitFor(() => screen.getByRole('option', { name: 'Shop · Globex' }));

    fireEvent.change(search, { target: { value: 'glob' } });
    await waitFor(() => screen.getByRole('option', { name: 'Globex' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Globex']);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    expect(trigger().textContent).toBe('Shop · Globex');
  });

  it('says to log in again when the sign-in has ended', async () => {
    answerList = () =>
      jsonResponse<object>({ message: 'Authentication required', guidance: 'reauthenticate' }, 401);
    renderSelect({ party: 'customer', value: '', onChange: () => {} });
    await openPopover();
    await waitFor(() => screen.getByText('Your sign-in has ended. Please log in again.'));
    screen.getByRole('button', { name: 'Login' });
  });

  it('says the list could not be loaded, keeps the search box, and loads it on "Try again"', async () => {
    const answerFound = answerList;
    answerList = () => jsonResponse<object>({ message: 'Server unavailable' }, 500);
    renderSelect({ party: 'customer', value: '', onChange: () => {} });
    const search = await openPopover();
    await waitFor(() => screen.getByText('Could not load customers'));
    screen.getByText('Server unavailable');
    expect(screen.queryByText('No customers found.')).toBeNull();
    expect(search.closest('[inert]')).toBeNull();

    answerList = answerFound;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => screen.getByRole('option', { name: 'Globex' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps selected customers removable when the list fails', async () => {
    const onChange = mock((_value: string[]) => {});
    answerList = () => jsonResponse<object>({ message: 'Server unavailable' }, 500);
    renderSelect({
      party: 'customer',
      multiple: true,
      value: [ada.id, globex.id],
      onChange,
    });
    await openPopover();
    await waitFor(() => screen.getByRole('alert'));
    fireEvent.click(screen.getByRole('option', { name: 'Globex' }));
    expect(onChange).toHaveBeenCalledWith([ada.id]);
  });

  it('labels selected values outside the list with one batch, and reads none while searching', async () => {
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20, total: 3 }));
    renderSelect({
      party: 'customer',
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

  it('reads nothing by id when a customer picked from the list leaves the results', async () => {
    const Picker = () => {
      const [value, setValue] = useState<string[]>([]);
      return (
        <CustomerRelationshipSelect
          aria-label="Customer"
          party="customer"
          multiple
          value={value}
          onChange={setValue}
        />
      );
    };
    render(
      <QueryClientProvider client={client}>
        <Picker />
      </QueryClientProvider>,
    );
    const search = await openPopover();
    await waitFor(() => screen.getByRole('option', { name: 'Globex' }));
    fireEvent.click(screen.getByRole('option', { name: 'Globex' }));

    answerList = () => jsonResponse<object>(paginatedBody([], { pageSize: 20 }));
    fireEvent.change(search, { target: { value: 'zzz' } });
    await waitFor(() => screen.getByText('No customers found.'));
    expect(trigger().textContent).toBe('Globex');
    expect(batchedPaths).toEqual([]);
  });

  it('does not offer a customer that was deleted', async () => {
    answerList = () =>
      jsonResponse<object>(paginatedBody([deleted, ada], { pageSize: 20, total: 30 }));
    renderSelect({ party: 'customer', value: '', onChange: () => {} });
    await openPopover();
    await waitFor(() => screen.getByRole('option'));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Ada Moreno · ada@moreno.test',
    ]);
    screen.getByText('Showing 1 of 30. Search to find others.');
  });

  it('keeps selected values that were deleted or are not readable, to be deselected one at a time', async () => {
    const unavailableRows = [globex, globexShop, deleted];
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20 }));
    answerRead = (row) => {
      if (row === globex) return failedWith(403, 'PERMISSION_DENIED');
      return row === globexShop ? failedWith(404, 'RESOURCE_NOT_FOUND') : found(deleted);
    };
    const onChange = mock((_value: string[]) => {});
    const select = (rows: CustomerRelationshipRow[]) => (
      <QueryClientProvider client={client}>
        <CustomerRelationshipSelect
          aria-label="Customer"
          party="customer"
          multiple
          value={rows.map(({ id }) => id)}
          onChange={onChange}
        />
      </QueryClientProvider>
    );
    const unavailable = () => screen.getAllByRole('option', { name: 'Unavailable customer' });
    const { rerender } = render(select([ada, ...unavailableRows]));
    await openPopover();
    await waitFor(() => expect(unavailable()).toHaveLength(3));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(unavailable()[2] as Element);
    const remaining = [ada, globex, globexShop];
    expect(onChange).toHaveBeenCalledWith(remaining.map(({ id }) => id));
    rerender(select(remaining));
    await settle();
    expect(unavailable()).toHaveLength(2);
    expect(batchedPaths).toHaveLength(1);
  });

  it('reads a refused value once, and keeps listing it after a search, a return to the window and a reconnect', async () => {
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20 }));
    answerRead = () => failedWith(403, 'PERMISSION_DENIED');
    renderSelect({ party: 'customer', multiple: true, value: [globex.id], onChange: () => {} });
    const search = await openPopover();
    const unavailable = () => screen.queryByRole('option', { name: 'Unavailable customer' });
    await waitFor(() => expect(unavailable()).not.toBeNull());

    fireEvent.change(search, { target: { value: 'ada' } });
    await waitFor(() => expect(listRequests).toHaveLength(2));
    await waitFor(() => screen.getByRole('option'));
    expect(unavailable()).toBeNull();
    fireEvent.change(search, { target: { value: '' } });
    await waitFor(() => screen.getAllByRole('option'));
    expect(unavailable()).not.toBeNull();

    for (const event of ['visibilitychange', 'offline', 'online'])
      window.dispatchEvent(new Event(event));
    await settle();
    expect(unavailable()).not.toBeNull();
    expect(batchedPaths).toHaveLength(1);
    expect(listRequests).toHaveLength(2);
  });

  it('never calls a customer unavailable because its label failed to load', async () => {
    answerRead = (row) => (row === ada ? found(row) : failedWith(429, 'RATE_LIMITED'));
    renderSelect({
      party: 'customer',
      multiple: true,
      value: [ada.id, globex.id],
      onChange: () => {},
    });
    await waitFor(() =>
      expect(trigger().textContent).toBe('Ada Moreno · ada@moreno.test, Could not load customer'),
    );
  });
});
