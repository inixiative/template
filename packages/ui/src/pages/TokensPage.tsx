/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import { Icon } from '@iconify/react';
import type { MeCreateTokenData, OrganizationReadManyTokensResponse } from '@template/sdk';
import {
  ActionButtonsSkeleton,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Confirmation,
  Page,
  Skeleton,
  SkeletonText,
  Table,
} from '@template/ui/components';
import { CreateTokenModal } from '@template/ui/components/settings/CreateTokenModal';
import { SecretRevealModal } from '@template/ui/components/utility/SecretRevealModal';
import {
  createOptimisticListTarget,
  useHasTenantMembership,
  useOptimisticMutation,
  usePaginatedData,
  usePermissions,
  useSectionOpen,
} from '@template/ui/hooks';
import {
  authenticatedContextToMembershipOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import { tokenContextQueries } from '@template/ui/lib/tokenContextQueries';
import { EDITOR_DRAFT, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useRef, useState } from 'react';

type Token = OrganizationReadManyTokensResponse['data'][number];
type CreatedToken = Token & { key: string };

type TokenSectionProps = {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
  title?: string;
  description?: string;
  sectionKey: string;
};

const TokenSection = ({
  context,
  ownerModel,
  title,
  description,
  sectionKey,
}: TokenSectionProps) => {
  const [isModalOpen, setIsModalOpen] = useSectionOpen(
    sectionKey === 'member' ? 'create-token-member' : 'create-token',
  );
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const { ownerKey } = usePermissions('token', undefined, ownerModel);
  const tokenQueries = tokenContextQueries(context, { ownerModel });
  const paginatedTokens = usePaginatedData(tokenQueries.readMany);

  const deleteMutation = useOptimisticMutation({
    mutationFn: tokenQueries.delete.mutationFn,
    targets: [
      createOptimisticListTarget<Token>({
        queryKey: tokenQueries.readMany.queryKey,
        operation: 'delete',
      }),
    ],
  });

  const createMutation = useOptimisticMutation({
    mutationFn: tokenQueries.create.mutationFn,
    targets: [
      createOptimisticListTarget<Token, unknown, { data: CreatedToken }>({
        queryKey: tokenQueries.readMany.queryKey,
        operation: 'create',
        optimisticExtras: { createdAt: new Date().toISOString(), lastUsedAt: null },
        itemFromResponse: ({ data: { key: _key, ...token } }) => token,
      }),
    ],
    mutationOptions: {
      onSuccess: () => {
        useAppStore.getState().editors.token.remove({ ownerKey, id: EDITOR_DRAFT });
      },
    },
  });

  const columns = [
    {
      key: 'name',
      label: 'Name',
      skeleton: <SkeletonText width="10rem" />,
      render: (item: Token) => <span className="font-medium">{item.name}</span>,
    },
    {
      key: 'createdAt',
      label: 'Created',
      skeleton: <SkeletonText width="5.5rem" />,
      render: (item: Token) => (
        <span className="text-muted-foreground">{formatLocalDate(item.createdAt)}</span>
      ),
    },
    {
      key: 'lastUsedAt',
      label: 'Last Used',
      skeleton: <SkeletonText width="5.5rem" />,
      render: (item: Token) => (
        <span className="text-muted-foreground">
          {item.lastUsedAt ? formatLocalDate(item.lastUsedAt) : 'Never'}
        </span>
      ),
    },
    {
      key: 'expiresAt',
      label: 'Expires',
      render: (item: Token) => (
        <span className="text-muted-foreground">
          {item.expiresAt ? formatLocalDate(item.expiresAt) : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: '',
      skeleton: <ActionButtonsSkeleton />,
      render: (item: Token) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Delete ${item.name}`}
            onClick={() => deleteMutation.mutate({ path: { id: item.id } })}
            confirmation={
              <Confirmation
                title={`Delete ${item.name}?`}
                description="Anything that signs in with this token stops working right away."
                confirmLabel="Delete token"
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

  const handleCreate = (body: Pick<MeCreateTokenData['body'], 'name' | 'role' | 'expiresAt'>) => {
    createMutation.mutate(
      { body },
      {
        onSuccess: (response) => {
          setRevealedKey(response.data?.key ?? null);
          setIsModalOpen(false);
        },
      },
    );
  };

  const createButton = (
    <Button ref={createButtonRef} onClick={() => setIsModalOpen(true)}>
      <Icon icon="lucide:plus" className="h-4 w-4 mr-2" />
      Create token
    </Button>
  );

  const table = (
    <Skeleton query={paginatedTokens.query}>
      {(tokens) => (
        <Table
          columns={columns}
          data={tokens?.data}
          keyExtractor={(item) => item.id}
          pagination={paginatedTokens.pagination}
          emptyMessage="No API tokens created yet"
          empty={{
            icon: 'lucide:key-round',
            description: 'Tokens let scripts and integrations call the API on your behalf.',
            action: { label: 'Create token', onClick: () => setIsModalOpen(true) },
          }}
        />
      )}
    </Skeleton>
  );

  return (
    <>
      {title ? (
        <Card data-testid={`tokens-${sectionKey}`}>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>{title}</CardTitle>
              {description ? <CardDescription>{description}</CardDescription> : null}
            </div>
            {createButton}
          </CardHeader>
          <CardContent>{table}</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">{createButton}</div>
          {table}
        </div>
      )}

      {isModalOpen && !revealedKey && (
        <CreateTokenModal
          ownerKey={ownerKey}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleCreate}
          isSaving={createMutation.isPending}
        />
      )}

      <SecretRevealModal
        secret={revealedKey}
        title="Your new API token"
        label="API token"
        onDismiss={() => setRevealedKey(null)}
        finalFocus={createButtonRef}
      />
    </>
  );
};

export const TokensPage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context);

  return (
    <Page title="API tokens" description="Create and manage API tokens for programmatic access">
      {tenant ? (
        <div className="space-y-6">
          {hasMembership && membershipOwnerModel ? (
            <TokenSection
              context={context}
              ownerModel={membershipOwnerModel}
              sectionKey="member"
              title={`Yours in ${tenant.name}`}
              description={`Tokens that act as you within ${tenant.name}. Only you and its owners see them.`}
            />
          ) : null}
          <TokenSection
            context={context}
            sectionKey="tenant"
            title={`${tenant.name}'s tokens`}
            description={`Tokens that act as ${tenant.name}.`}
          />
        </div>
      ) : (
        <TokenSection context={context} sectionKey="user" />
      )}
    </Page>
  );
};
