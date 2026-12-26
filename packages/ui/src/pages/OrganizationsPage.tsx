/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import { Icon } from '@iconify/react';
import type { HydratedRecord } from '@template/db';
import {
  type MeReadManyOrganizationsResponse,
  meReadManyOrganizations,
  meReadManyOrganizationsQueryKey,
  type OrganizationCreateData,
  type OrganizationDeleteData,
  organizationCreate,
  organizationDelete,
} from '@template/sdk';
import {
  ActionButtonsSkeleton,
  Button,
  Confirmation,
  Page,
  Skeleton,
  SkeletonText,
  Table,
} from '@template/ui/components';
import { CreateOrganizationModal } from '@template/ui/components/organizations/CreateOrganizationModal';
import {
  createOptimisticListTarget,
  OPTIMISTIC_LIST_ITEM_ID,
  useOptimisticMutation,
  usePaginatedData,
} from '@template/ui/hooks';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { canActOnRecordIfPresent } from '@template/ui/lib/canActOnRecordIfPresent';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import { useAppStore } from '@template/ui/store';
import { countBy } from 'es-toolkit';
import { useCallback, useMemo, useState } from 'react';

type Organization = NonNullable<MeReadManyOrganizationsResponse>['data'][number];

export const OrganizationsPage = () => {
  const permissions = useAppStore((state) => state.permissions);
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const refreshMe = useAppStore((state) => state.auth.refreshMe);
  const spaces = useAppStore((state) => state.auth.spaces);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const spaceCountByOrg = useMemo(
    () => countBy(Object.values(spaces ?? {}), (item) => item.organizationId),
    [spaces],
  );

  const paginatedOrganizations = usePaginatedData({
    queryKey: meReadManyOrganizationsQueryKey(),
    queryFn: apiQuery((requestOptions: Parameters<typeof meReadManyOrganizations>[0]) =>
      meReadManyOrganizations(requestOptions),
    ),
  });

  const deleteMutation = useOptimisticMutation({
    mutationFn: apiMutation((requestOptions: Parameters<typeof organizationDelete>[0]) =>
      organizationDelete(requestOptions),
    ),
    targets: [
      createOptimisticListTarget<Organization, Omit<OrganizationDeleteData, 'url'>>({
        queryKey: meReadManyOrganizationsQueryKey(),
        operation: 'delete',
      }),
    ],
    mutationOptions: {
      onSuccess: () => refreshMe(),
    },
  });

  const createMutation = useOptimisticMutation({
    mutationFn: apiMutation((requestOptions: Parameters<typeof organizationCreate>[0]) =>
      organizationCreate(requestOptions),
    ),
    targets: [
      createOptimisticListTarget<Organization, Omit<OrganizationCreateData, 'url'>>({
        queryKey: meReadManyOrganizationsQueryKey(),
        operation: 'create',
        optimisticExtras: {
          organizationUser: { role: 'owner' } as Organization['organizationUser'],
        },
      }),
    ],
    mutationOptions: {
      onSuccess: () => refreshMe(),
    },
  });

  const openOrganization = useCallback(
    (org: Organization) => {
      if (org.id === OPTIMISTIC_LIST_ITEM_ID) return;
      navigateKeepingSearchParams(`/dashboard?org=${org.id}`, 'spoof');
    },
    [navigateKeepingSearchParams],
  );

  const columns = useMemo(
    () => [
      {
        key: 'name',
        label: 'Organization',
        sortKey: 'name',
        skeleton: <SkeletonText width="10rem" />,
        render: (org: Organization) => (
          <Button
            type="button"
            variant="ghost"
            disabled={org.id === OPTIMISTIC_LIST_ITEM_ID}
            className="h-auto whitespace-normal p-0 text-left font-medium"
            onClick={(event) => {
              event.stopPropagation();
              openOrganization(org);
            }}
          >
            {org.name}
          </Button>
        ),
      },
      {
        key: 'role',
        label: 'Your Role',
        skeleton: <SkeletonText width="4rem" />,
        render: (org: Organization) => (
          <span className="capitalize">{org.organizationUser?.role ?? '—'}</span>
        ),
      },
      {
        key: 'spacesCount',
        label: 'Spaces',
        skeleton: <SkeletonText width="2rem" />,
        render: (org: Organization) => spaceCountByOrg[org.id] ?? 0,
      },
      {
        key: 'createdAt',
        label: 'Joined',
        sortKey: 'createdAt',
        skeleton: <SkeletonText width="5.5rem" />,
        render: (org: Organization) =>
          org.id === OPTIMISTIC_LIST_ITEM_ID ? 'Saving…' : formatLocalDate(org.createdAt),
      },
      {
        key: 'actions',
        label: '',
        skeleton: <ActionButtonsSkeleton />,
        render: (org: Organization) => {
          return (
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Delete ${org.name}`}
                onClick={() => deleteMutation.mutate({ path: { id: org.id } })}
                confirmation={
                  <Confirmation
                    title={`Delete ${org.name}?`}
                    description="Everyone in it loses access, and its spaces and projects are deleted with it."
                    confirmLabel="Delete organization"
                    variant="destructive"
                    phrase={org.name}
                  />
                }
                show={canActOnRecordIfPresent(
                  permissions,
                  'organization',
                  org as unknown as HydratedRecord,
                  'own',
                )}
              >
                <Icon icon="lucide:trash-2" className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          );
        },
      },
    ],
    [permissions, deleteMutation.mutate, spaceCountByOrg, openOrganization],
  );

  const handleCreate = (name: string, slug: string) => {
    createMutation.mutate(
      { body: { name, slug } },
      { onSuccess: () => setIsCreateModalOpen(false) },
    );
  };

  return (
    <>
      <Page
        title="Organizations"
        description="Organizations you belong to. Open one to work in its context."
        actions={
          <Button onClick={() => setIsCreateModalOpen(true)}>
            <Icon icon="lucide:plus" className="h-4 w-4 mr-2" />
            Create organization
          </Button>
        }
      >
        <Skeleton query={paginatedOrganizations.query}>
          {(organizations) => (
            <Table
              columns={columns}
              data={organizations?.data}
              keyExtractor={(org) => org.id}
              pagination={paginatedOrganizations.pagination}
              sort={paginatedOrganizations.sort}
              onRowClick={openOrganization}
              emptyMessage="You don't belong to any organizations yet"
              empty={{
                icon: 'lucide:building-2',
                description: 'Create one to share members, spaces and settings with other people.',
                action: { label: 'Create organization', onClick: () => setIsCreateModalOpen(true) },
              }}
            />
          )}
        </Skeleton>
      </Page>

      {isCreateModalOpen && (
        <CreateOrganizationModal
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={handleCreate}
          isSaving={createMutation.isPending}
        />
      )}
    </>
  );
};
