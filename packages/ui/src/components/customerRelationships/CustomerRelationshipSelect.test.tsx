/**
 * @atlas
 * @kind test
 * @partOf primitive:ui, feature:customer
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  buildCustomerRelationship,
  buildOrganization,
  buildSpace,
  buildUser,
} from '@template/db/test';
import { CustomerRelationshipSelect } from '@template/ui/components/customerRelationships/CustomerRelationshipSelect';
import type { CustomerRelationshipRow } from '@template/ui/lib/customerRelationshipContextQueries';
import { useAppStore } from '@template/ui/store';
import type { TenantContext } from '@template/ui/store/types/tenant';
import { batchExecuteResponse } from '@template/ui/test/batchExecuteResponse';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type ComponentProps, useState } from 'react';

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
let readableRows: CustomerRelationshipRow[];

const answerRead = (path: string) => {
  const row = readableRows.find(({ id }) => path === `/api/v1/customerRelationship/${id}`);
  if (row) return { status: 200, headers: {}, body: { data: row } };
  return {
    status: 403,
    headers: {},
    body: { error: 'PERMISSION_DENIED', message: 'Access denied' },
  };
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
  const { entity: provider } = await buildOrganization({ name: 'Provider' });
  const { entity: user } = await buildUser({ name: 'Ada Moreno', email: 'ada@moreno.test' });
  const { entity: organization } = await buildOrganization({ name: 'Globex' });
  const { entity: space } = await buildSpace({ name: 'Shop' }, { organization });
  const rowOf = async (
    customer: Pick<
      CustomerRelationshipRow,
      'customerModel' | 'customerUserId' | 'customerOrganizationId' | 'customerSpaceId'
    >,
    party: object,
  ): Promise<CustomerRelationshipRow> => {
    const { entity } = await buildCustomerRelationship({
      ...customer,
      providerModel: 'Organization',
      providerOrganizationId: provider.id,
    });
    return { ...entity.__serialize(), ...party };
  };
  ada = await rowOf(
    { customerModel: 'User', customerUserId: user.id },
    { customerUser: user.__serialize() },
  );
  globex = await rowOf(
    { customerModel: 'Organization', customerOrganizationId: organization.id },
    { customerOrganization: organization.__serialize() },
  );
  globexShop = await rowOf(
    { customerModel: 'Space', customerSpaceId: space.id },
    { customerSpace: { ...space.__serialize(), organization: organization.__serialize() } },
  );
  organizationId = provider.id;
  spaceId = space.id;

  setContext({ type: 'organization', organization: { id: organizationId } } as TenantContext);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, throwOnError: true } } });
  listRequests = [];
  batchedPaths = [];
  readableRows = [ada, globex, globexShop];
  answerList = () =>
    jsonResponse<object>(paginatedBody([globexShop, ada, globex], { pageSize: 20 }));

  const intercept = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.pathname === '/api/v1/batch/execute') {
      const { requests } = (await request.json()) as { requests: { path: string }[][] };
      const paths = (requests[0] ?? []).map(({ path }) => path);
      batchedPaths.push(paths);
      return batchExecuteResponse(paths.map(answerRead));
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

  it("reads the side it is given, from the signed-in context's own list", async () => {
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
    renderSelect({ side: 'customer', value: '', onChange: () => {} });
    const search = await openPopover();
    await waitFor(() => screen.getByText('Showing 1 of 143. Search to find others.'));

    fireEvent.change(search, { target: { value: 'glob' } });
    await waitFor(() => screen.getByText('Globex'));
    expect(screen.queryByText('Ada Moreno · ada@moreno.test')).toBeNull();
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it('says the list could not be loaded instead of saying nobody was found', async () => {
    answerList = () => jsonResponse<object>({ message: 'Server unavailable' }, 500);
    renderSelect({ side: 'customer', value: '', onChange: () => {} });
    await openPopover();
    await waitFor(() => screen.getByText('Could not load customers. Server unavailable'));
    expect(screen.queryByText('No customers found.')).toBeNull();
  });

  it('labels saved values outside the list with one batch', async () => {
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20, total: 3 }));
    renderSelect({
      side: 'customer',
      multiple: true,
      value: [globex.id, globexShop.id],
      onChange: () => {},
    });
    await waitFor(() => expect(trigger().textContent).toBe('Globex, Shop · Globex'));
    expect(batchedPaths).toEqual([
      [globex, globexShop].map(({ id }) => `/api/v1/customerRelationship/${id}`),
    ]);
  });

  it('keeps a saved value it cannot read, shown as unavailable, until it is unticked', async () => {
    readableRows = [ada];
    answerList = () => jsonResponse<object>(paginatedBody([ada], { pageSize: 20 }));
    const onChange = mock((_value: string[]) => {});
    const Harness = () => {
      const [value, setValue] = useState([ada.id, globex.id]);
      return (
        <CustomerRelationshipSelect
          aria-label="Customer"
          side="customer"
          multiple
          value={value}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    };
    render(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(trigger().textContent).toBe('Ada Moreno · ada@moreno.test, Unavailable customer'),
    );
    expect(onChange).not.toHaveBeenCalled();

    await openPopover();
    fireEvent.click(
      await waitFor(() => screen.getByRole('option', { name: 'Unavailable customer' })),
    );
    expect(onChange).toHaveBeenCalledWith([ada.id]);
    await waitFor(() => expect(trigger().textContent).toBe('Ada Moreno · ada@moreno.test'));
  });
});
