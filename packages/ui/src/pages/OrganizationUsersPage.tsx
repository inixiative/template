/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */

import { Icon } from '@iconify/react';
import type { HydratedRecord } from '@template/db';
import { Role } from '@template/db/generated/client/enums';
import { polymorphicAxis, polymorphicPartyKey } from '@template/db/registries/falsePolymorphism';
import {
  type OrganizationReadManyUsersResponse,
  type OrganizationUserDeleteData,
  sdk,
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
import { InviteUserModal } from '@template/ui/components/users/InviteUserModal';
import {
  createOptimisticListTarget,
  useOptimisticMutation,
  usePaginatedData,
  useSectionOpen,
} from '@template/ui/hooks';
import { useCreateInquiryMutation } from '@template/ui/hooks/inquiry/useCreateInquiryMutation';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { canActOnRecordIfPresent } from '@template/ui/lib/canActOnRecordIfPresent';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import { inquiryRecordForPermissionCheck } from '@template/ui/lib/inquiries/inquiryRecordForPermissionCheck';
import { inviteUserDraftKey, useAppStore } from '@template/ui/store';

type OrganizationUser = OrganizationReadManyUsersResponse['data'][number];

type OrganizationUsersPageProps = {
  organizationId: string;
};

export const OrganizationUsersPage = ({ organizationId }: OrganizationUsersPageProps) => {
  const [isInviteModalOpen, setIsInviteModalOpen] = useSectionOpen('invite');
  const permissions = useAppStore((state) => state.permissions);
  const tenant = useAppStore((state) => state.tenant);

  // Filter roles to only those the current actor can invite via inquiry.send permission.
  const inviteRoles = (Object.values(Role) as Role[]).filter((role) =>
    canActOnRecordIfPresent(
      permissions,
      'inquiry',
      inquiryRecordForPermissionCheck(
        {
          type: 'inviteOrganizationUser',
          sourceModel: 'Organization',
          targetModel: 'User',
          content: { role },
        },
        'source',
        { organization: { id: organizationId } },
      ),
      'send',
    ),
  );

  const membersQuery = apiQueryOptions(sdk.organization.user.readMany, {
    path: { id: organizationId },
  });
  const paginatedMembers = usePaginatedData(membersQuery);

  const deleteMutation = useOptimisticMutation({
    mutationFn: apiMutation(sdk.organizationUser.delete),
    targets: [
      createOptimisticListTarget<OrganizationUser, Omit<OrganizationUserDeleteData, 'url'>>({
        queryKey: membersQuery.queryKey,
        operation: 'delete',
        itemId: (member) => member.organizationUser.id,
      }),
    ],
  });

  const inviteMutation = useCreateInquiryMutation();

  const columns = [
    {
      key: 'user.name',
      label: 'Name',
      skeleton: <SkeletonText width="8rem" />,
      render: (orgUser: OrganizationUser) => (
        <span className="font-medium">{orgUser.name || 'N/A'}</span>
      ),
    },
    {
      key: 'user.email',
      label: 'Email',
      skeleton: <SkeletonText width="12rem" />,
      render: (orgUser: OrganizationUser) => orgUser.email || 'N/A',
    },
    {
      key: 'role',
      label: 'Role',
      skeleton: <SkeletonText width="4rem" />,
      render: (orgUser: OrganizationUser) => (
        <span className="capitalize">{orgUser.organizationUser.role}</span>
      ),
    },
    {
      key: 'createdAt',
      label: 'Joined',
      skeleton: <SkeletonText width="5.5rem" />,
      render: (orgUser: OrganizationUser) => formatLocalDate(orgUser.organizationUser.createdAt),
    },
    {
      key: 'actions',
      label: '',
      skeleton: <ActionButtonsSkeleton />,
      render: (orgUser: OrganizationUser) => {
        const member = orgUser.organizationUser;
        const memberRecord = {
          ...member,
          organization: { id: member.organizationId },
          user: { id: member.userId },
        } as unknown as HydratedRecord;

        return (
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              aria-label="Remove member"
              onClick={() => deleteMutation.mutate({ path: { id: member.id } })}
              confirmation={
                <Confirmation
                  title={`Remove ${orgUser.name ?? orgUser.email}?`}
                  description="They lose access to this organization and its spaces."
                  confirmLabel="Remove member"
                  variant="destructive"
                />
              }
              show={canActOnRecordIfPresent(
                permissions,
                'organizationUser',
                memberRecord,
                'delete',
              )}
            >
              <Icon icon="lucide:trash-2" className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        );
      },
    },
  ];

  const inviteOwnerKey = polymorphicPartyKey(polymorphicAxis('Inquiry', 'sourceModel'), {
    sourceModel: 'Organization',
    sourceOrganizationId: organizationId,
  });
  const inviteDraftKey = inviteOwnerKey ? inviteUserDraftKey(inviteOwnerKey) : undefined;

  const handleInvite = (email: string, role: string) => {
    inviteMutation.mutate(
      {
        inquiry: {
          type: 'inviteOrganizationUser',
          sourceOrganizationId: organizationId,
          sourceSpaceId: null,
          targetOrganizationId: null,
        },
        call: () =>
          apiMutation(sdk.organization.inquiry.create)({
            path: { id: organizationId },
            body: {
              type: 'inviteOrganizationUser',
              status: 'sent',
              content: { role },
              targetModel: 'User',
              targetEmail: email,
            },
          }),
        optimisticItem: { type: 'inviteOrganizationUser', status: 'sent', targetEmail: email },
        onSuccess: () => {
          if (inviteDraftKey) useAppStore.getState().editors.inquiry.remove(inviteDraftKey);
        },
      },
      {
        onSuccess: () => {
          setIsInviteModalOpen(false);
        },
      },
    );
  };

  const _organization = tenant.context.organization;

  return (
    <>
      <Page
        title="Members"
        description="Manage who belongs to this organization and the role each user has."
        actions={
          <Button onClick={() => setIsInviteModalOpen(true)} show={inviteRoles.length > 0}>
            <Icon icon="lucide:user-plus" className="h-4 w-4 mr-2" />
            Invite member
          </Button>
        }
      >
        <Skeleton query={paginatedMembers.query}>
          {(members) => (
            <Table
              columns={columns}
              data={members?.data}
              keyExtractor={(user) => user.id}
              pagination={paginatedMembers.pagination}
              emptyMessage="No users in this organization yet"
              empty={{
                icon: 'lucide:users',
                description: 'Invite people to collaborate in this organization.',
                action:
                  inviteRoles.length > 0
                    ? { label: 'Invite member', onClick: () => setIsInviteModalOpen(true) }
                    : undefined,
              }}
            />
          )}
        </Skeleton>
      </Page>

      {isInviteModalOpen && (
        <InviteUserModal
          draftKey={inviteDraftKey}
          onClose={() => setIsInviteModalOpen(false)}
          onSubmit={handleInvite}
          isSaving={inviteMutation.isPending}
          title="Invite User to Organization"
          roles={inviteRoles}
        />
      )}
    </>
  );
};
