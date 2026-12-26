/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import {
  type OrganizationReadManySpacesResponse,
  organizationReadManySpaces,
  organizationReadManySpacesQueryKey,
} from '@template/sdk';
import { Button, Page, Skeleton, SkeletonText, Table } from '@template/ui/components';
import { usePaginatedData } from '@template/ui/hooks';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import { useAppStore } from '@template/ui/store';

type Space = OrganizationReadManySpacesResponse['data'][number];

type OrganizationSpacesPageProps = {
  organizationId: string;
};

export const OrganizationSpacesPage = ({ organizationId }: OrganizationSpacesPageProps) => {
  const tenant = useAppStore((state) => state.tenant);
  const authSpaceUsers = useAppStore((state) => state.auth.spaceUsers);

  const paginatedSpaces = usePaginatedData({
    queryKey: organizationReadManySpacesQueryKey({ path: { id: organizationId } }),
    queryFn: apiQuery((requestOptions: Parameters<typeof organizationReadManySpaces>[0]) =>
      organizationReadManySpaces({ ...requestOptions, path: { id: organizationId } }),
    ),
  });

  const openSpace = (space: Space) => tenant.switchToSpaceContext(space.id);
  const columns = [
    {
      key: 'name',
      label: 'Space',
      skeleton: <SkeletonText width="10rem" />,
      render: (space: Space) => (
        <Button
          type="button"
          variant="ghost"
          className="h-auto whitespace-normal p-0 text-left font-medium"
          onClick={(event) => {
            event.stopPropagation();
            openSpace(space);
          }}
        >
          {space.name}
        </Button>
      ),
    },
    {
      key: 'role',
      label: 'Your Role',
      skeleton: <SkeletonText width="4rem" />,
      render: (space: Space) => {
        const role = authSpaceUsers?.[space.id]?.role;
        return <span className="capitalize">{role ?? '—'}</span>;
      },
    },
    {
      key: 'createdAt',
      label: 'Created',
      skeleton: <SkeletonText width="5.5rem" />,
      render: (space: Space) => formatLocalDate(space.createdAt),
    },
  ];

  return (
    <Page
      title="Spaces"
      description="Spaces within this organization. Open one to work in its context."
    >
      <Skeleton query={paginatedSpaces.query}>
        {(spaces) => (
          <Table
            columns={columns}
            data={spaces?.data}
            keyExtractor={(space) => space.id}
            pagination={paginatedSpaces.pagination}
            onRowClick={openSpace}
            emptyMessage="No spaces in this organization yet"
            empty={{
              icon: 'lucide:layout-grid',
              description: 'Spaces created in this organization will appear here.',
            }}
          />
        )}
      </Skeleton>
    </Page>
  );
};
