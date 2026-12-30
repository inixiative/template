/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { describe, expect, it } from 'bun:test';
import { type AdminCommunicationLogReadManyResponse, sdk } from '@template/sdk';
import { ListFilters } from '@template/ui/components/primitives/ListFilters';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { usePaginatedData } from '@template/ui/hooks';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { buildActor } from '@template/ui/test/buildActor';
import { jsonResponse } from '@template/ui/test/jsonResponse';
import { paginatedBody } from '@template/ui/test/paginatedBody';
import { withPage } from '@template/ui/test/withPage';
import { fireEvent, screen, waitFor } from '@testing-library/react';

const EnumOnlyListFixture = () => {
  const list = usePaginatedData(apiQueryOptions(sdk.admin.communicationLog.readMany));

  return (
    <div>
      <ListFilters
        list={list}
        searchLabel="Search logs"
        searchPlaceholder="Search…"
        filters={[
          {
            field: 'status',
            label: 'Filter by status',
            allLabel: 'All statuses',
            labels: { failed: 'Delivery failed' },
          },
          { field: 'emailTemplate.slug', label: 'Filter by template', allLabel: 'All templates' },
        ]}
      >
        <span>extra-control</span>
      </ListFilters>
      <Skeleton query={list.query}>
        {(logs) => <span>{`rows:${logs?.data.length ?? 0}`}</span>}
      </Skeleton>
    </div>
  );
};

describe('ListFilters', () => {
  it('auto-derives enum capabilities from the list SDK queryKey _id, supports custom labels and children, and omits sourced selects without sourceValues', async () => {
    const requests: URLSearchParams[] = [];

    await withPage(
      <EnumOnlyListFixture />,
      {
        actor: await buildActor(),
        path: '/communications/emailLog',
        routes: {
          'GET /api/admin/communicationLog': (_request, url) => {
            requests.push(url.searchParams);
            return jsonResponse<AdminCommunicationLogReadManyResponse>(
              paginatedBody([], { pageSize: 20, total: 0 }),
            );
          },
        },
      },
      async () => {
        await screen.findByText('rows:0');
        expect(screen.queryByLabelText('Filter by template')).toBeNull();
        expect(screen.getByRole('option', { name: 'Delivery failed' })).toBeTruthy();
        expect(screen.getByText('extra-control')).toBeTruthy();

        fireEvent.change(screen.getByLabelText('Filter by status'), {
          target: { value: 'failed' },
        });
        await waitFor(() =>
          expect(requests.at(-1)?.get('searchFields[status][equals]')).toBe('failed'),
        );
      },
    );
  });

  it('renders nothing when capabilities are absent and children are falsy', async () => {
    const EmptyFixture = () => (
      <div data-testid="wrapper">
        <ListFilters
          list={{
            search: '',
            filters: {},
            setSearch: () => {},
            setFilter: () => {},
            capabilities: undefined,
          }}
          searchPlaceholder="Search…"
        >
          {false}
          {null}
        </ListFilters>
      </div>
    );

    await withPage(
      <EmptyFixture />,
      { actor: await buildActor(), path: '/', routes: {} },
      async () => {
        expect(screen.getByTestId('wrapper').innerHTML).toBe('');
      },
    );
  });
});
