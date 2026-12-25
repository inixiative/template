/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import { Icon } from '@iconify/react';
import { queryOptions } from '@tanstack/react-query';
import {
  type AuthProviderDeleteData,
  type AuthProviderUpdateData,
  authProviderDelete,
  authProviderUpdate,
  type OrganizationCreateAuthProviderData,
  type OrganizationReadAuthProviderResponses,
  organizationCreateAuthProvider,
  organizationReadAuthProvider,
  organizationReadAuthProviderQueryKey,
} from '@template/sdk';
import {
  ActionButtonsSkeleton,
  Badge,
  Button,
  Confirmation,
  Page,
  Skeleton,
  SkeletonText,
  Table,
} from '@template/ui/components';
import { AuthProviderModal } from '@template/ui/components/settings/AuthProviderModal';
import { createOptimisticListTarget, useOptimisticMutation } from '@template/ui/hooks';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useState } from 'react';

type AuthProvider = OrganizationReadAuthProviderResponses[200]['data']['organization'][number];

export const OrganizationAuthProvidersPage = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<AuthProvider | null>(null);
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const organizationId = context.organization!.id;

  const authProvidersQuery = queryOptions({
    queryKey: organizationReadAuthProviderQueryKey({ path: { id: organizationId } }),
    queryFn: apiQuery((requestOptions: Parameters<typeof organizationReadAuthProvider>[0]) =>
      organizationReadAuthProvider({ ...requestOptions, path: { id: organizationId } }),
    ),
  });

  const deleteMutation = useOptimisticMutation({
    mutationFn: apiMutation((requestOptions: Parameters<typeof authProviderDelete>[0]) =>
      authProviderDelete(requestOptions),
    ),
    targets: [
      createOptimisticListTarget<AuthProvider, Omit<AuthProviderDeleteData, 'url'>>({
        queryKey: authProvidersQuery.queryKey,
        operation: 'delete',
        listKey: 'organization',
      }),
    ],
  });

  const createMutation = useOptimisticMutation({
    mutationFn: apiMutation(
      (requestOptions: Parameters<typeof organizationCreateAuthProvider>[0]) =>
        organizationCreateAuthProvider(requestOptions),
    ),
    targets: [
      createOptimisticListTarget<AuthProvider, Omit<OrganizationCreateAuthProviderData, 'url'>>({
        queryKey: authProvidersQuery.queryKey,
        operation: 'create',
        listKey: 'organization',
      }),
    ],
  });

  const updateMutation = useOptimisticMutation({
    mutationFn: apiMutation((requestOptions: Parameters<typeof authProviderUpdate>[0]) =>
      authProviderUpdate(requestOptions),
    ),
    targets: [
      createOptimisticListTarget<AuthProvider, Omit<AuthProviderUpdateData, 'url'>>({
        queryKey: authProvidersQuery.queryKey,
        operation: 'update',
        listKey: 'organization',
      }),
    ],
  });

  const authProviderTypeLabel = (type: string) => {
    switch (type) {
      case 'EMAIL':
        return 'Email/Password';
      case 'OAUTH':
        return 'OAuth';
      case 'SAML':
        return 'SAML/SSO';
      default:
        return type;
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Name',
      skeleton: <SkeletonText width="8rem" />,
      render: (item: AuthProvider) => <span className="font-medium">{item.name}</span>,
    },
    {
      key: 'type',
      label: 'Type',
      skeleton: <SkeletonText width="4rem" />,
      render: (item: AuthProvider) => (
        <span className="text-muted-foreground">{authProviderTypeLabel(item.type)}</span>
      ),
    },
    {
      key: 'provider',
      label: 'Provider',
      skeleton: <SkeletonText width="5rem" />,
      render: (item: AuthProvider) => <span className="capitalize">{item.provider}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      skeleton: <Badge tone="muted">Disabled</Badge>,
      render: (item: AuthProvider) => (
        <Badge tone={item.enabled ? 'primary' : 'muted'}>
          {item.enabled ? 'Enabled' : 'Disabled'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: '',
      skeleton: <ActionButtonsSkeleton count={2} />,
      render: (item: AuthProvider) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Edit ${item.name}`}
            onClick={() => {
              setEditingProvider(item);
              setIsModalOpen(true);
            }}
          >
            <Icon icon="lucide:pencil" className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${item.name}`}
            onClick={() => deleteMutation.mutate({ path: { id: item.id } })}
            confirmation={
              <Confirmation
                title={`Delete ${item.name}?`}
                description="Nobody can sign in with it after this."
                confirmLabel="Delete provider"
                variant="destructive"
              />
            }
          >
            <Icon icon="lucide:trash-2" className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      ),
    },
  ];

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingProvider(null);
  };

  const handleAdd = (body: Omit<OrganizationCreateAuthProviderData['body'], 'config'>) =>
    createMutation.mutate(
      { path: { id: organizationId }, body: { ...body, config: {} } },
      { onSuccess: closeModal },
    );

  const handleEdit = (body: AuthProviderUpdateData['body']) => {
    if (!editingProvider) return;
    updateMutation.mutate({ path: { id: editingProvider.id }, body }, { onSuccess: closeModal });
  };

  return (
    <>
      <Page
        title="Authentication providers"
        description="Configure custom SSO and OAuth providers for your organization"
        actions={
          <Button onClick={() => setIsModalOpen(true)}>
            <Icon icon="lucide:plus" className="h-4 w-4 mr-2" />
            Add provider
          </Button>
        }
      >
        <Skeleton query={authProvidersQuery}>
          {(authProviders) => (
            <Table
              columns={columns}
              data={authProviders?.data?.organization}
              keyExtractor={(item) => item.id}
              emptyMessage="No custom auth providers configured"
              empty={{
                icon: 'lucide:shield-check',
                description:
                  'Platform email/password authentication is enabled by default. Add SSO or OAuth for your members.',
                action: { label: 'Add provider', onClick: () => setIsModalOpen(true) },
              }}
            />
          )}
        </Skeleton>
      </Page>

      {isModalOpen && (
        <AuthProviderModal
          onClose={closeModal}
          onSubmit={editingProvider ? handleEdit : handleAdd}
          provider={editingProvider ?? undefined}
          isSaving={createMutation.isPending || updateMutation.isPending}
        />
      )}
    </>
  );
};
