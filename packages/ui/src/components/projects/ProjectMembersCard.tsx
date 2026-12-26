/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type OrganizationReadManyUsersResponse,
  organizationReadManyUsers,
  organizationReadManyUsersQueryKey,
  organizationUserCreateManyEntitlements,
  organizationUserDeleteManyEntitlements,
} from '@template/sdk';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  List,
  ListRow,
  SearchableSelect,
} from '@template/ui/components/primitives';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { describeError } from '@template/ui/lib/describeError';
import { compact, partition } from 'es-toolkit';
import { useState } from 'react';

type Member = OrganizationReadManyUsersResponse['data'][number];
type ProjectMembersCardProps = { projectId: string; organizationId: string };

const nameOf = ({ name, email }: Member) => name || email;

const isOrganizationAdmin = ({ organizationUser: { role } }: Member) =>
  role === 'owner' || role === 'admin';

export const ProjectMembersCard = ({ projectId, organizationId }: ProjectMembersCardProps) => {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState('');
  const path = { id: organizationId };
  const query = { pageSize: 1000 };
  const membersQuery = queryOptions({
    queryKey: organizationReadManyUsersQueryKey({ path, query }),
    queryFn: apiQuery((opts: Parameters<typeof organizationReadManyUsers>[0]) =>
      organizationReadManyUsers({ ...opts, path, query, throwOnError: true }),
    ),
  });

  const projectEntitlementIdsOf = ({ organizationUser }: Member) =>
    organizationUser.targetEntitlements
      .filter(
        ({ sourceProjectId, resource, actions, where, lens }) =>
          sourceProjectId === projectId &&
          resource === 'Project' &&
          actions.length === 1 &&
          actions[0] === 'operate' &&
          where == null &&
          lens == null,
      )
      .map(({ id }) => id);

  const refreshMembers = () =>
    queryClient.invalidateQueries({ queryKey: organizationReadManyUsersQueryKey({ path }) });

  const addMutation = useMutation({
    mutationFn: (organizationUserId: string) =>
      apiMutation(organizationUserCreateManyEntitlements<true>)({
        path: { id: organizationUserId },
        body: [
          {
            resource: 'Project',
            actions: ['operate'],
            sourceModel: 'Project',
            sourceId: projectId,
          },
        ],
        throwOnError: true,
      }),
    onSuccess: () => {
      setSelectedId('');
      return refreshMembers();
    },
  });
  const removeMutation = useMutation({
    mutationFn: (member: Member) =>
      apiMutation(organizationUserDeleteManyEntitlements<true>)({
        path: { id: member.organizationUser.id },
        body: projectEntitlementIdsOf(member),
        throwOnError: true,
      }),
    onSuccess: refreshMembers,
  });
  const error = addMutation.error ?? removeMutation.error;

  const renderMember = (member: Member) => (
    <ListRow
      key={member.id}
      name={nameOf(member)}
      secondary={member.name ? member.email : undefined}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Remove ${nameOf(member)} from this project`}
          disabled={removeMutation.isPending}
          onClick={() => removeMutation.mutate(member)}
        >
          Remove
        </Button>
      }
    />
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Members added to this project</CardTitle>
        <CardDescription>
          Organization owners and admins already have access, and so does every member when the
          project is open to the organization. Add a member here to give them access of their own.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(error).message}
          </p>
        ) : null}
        <Skeleton query={membersQuery}>
          {(members) => {
            const [addedMembers, otherMembers] = partition(
              members?.data.filter((member) => !isOrganizationAdmin(member)) ?? [],
              (member) => projectEntitlementIdsOf(member).length > 0,
            );
            return (
              <div className="space-y-4">
                <List
                  items={members && addedMembers}
                  emptyMessage="No members added yet."
                  renderItem={renderMember}
                />
                <div className="space-y-1.5">
                  <Label htmlFor="project-member-add">Add a member</Label>
                  <div className="flex gap-2">
                    <SearchableSelect
                      id="project-member-add"
                      value={selectedId}
                      onChange={setSelectedId}
                      options={otherMembers.map((member) => ({
                        value: member.organizationUser.id,
                        label: compact([member.name, member.email]).join(' · '),
                      }))}
                      placeholder="Choose a member"
                      searchPlaceholder="Search members…"
                      emptyText="No other members found. Invite them to the organization first."
                    />
                    <Button
                      type="button"
                      disabled={!selectedId || addMutation.isPending}
                      onClick={() => addMutation.mutate(selectedId)}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            );
          }}
        </Skeleton>
      </CardContent>
    </Card>
  );
};
