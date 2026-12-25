/**
 * @atlas
 * @kind component
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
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
import { useAppStore } from '@template/ui/store';
import { partition } from 'es-toolkit';
import { useState } from 'react';

type Member = OrganizationReadManyUsersResponse['data'][number];
type ProjectPeopleCardProps = { projectId: string; organizationId: string };

const nameOf = ({ name, email }: Member) => name || email;

const isOrganizationAdmin = ({ organizationUser: { role } }: Member) =>
  role === 'owner' || role === 'admin';

export const ProjectPeopleCard = ({ projectId, organizationId }: ProjectPeopleCardProps) => {
  const queryClient = useQueryClient();
  const permissions = useAppStore((state) => state.permissions);
  const [selectedId, setSelectedId] = useState('');
  const path = { id: organizationId };
  const query = { pageSize: 1000 };
  const membersQuery = queryOptions({
    queryKey: organizationReadManyUsersQueryKey({ path, query }),
    queryFn: apiQuery((opts: Parameters<typeof organizationReadManyUsers>[0]) =>
      organizationReadManyUsers({ ...opts, path, query, throwOnError: true }),
    ),
  });

  const grantIdsOf = ({ organizationUser }: Member) =>
    organizationUser.targetEntitlements
      .filter(({ sourceProjectId }) => sourceProjectId === projectId)
      .map(({ id }) => id);

  const canChange = ({ organizationUser }: Member) =>
    permissions.check(
      'organizationUser',
      { ...organizationUser, organization: { id: organizationId } } as unknown as HydratedRecord,
      'changeEntitlements',
    );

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
        body: grantIdsOf(member),
        throwOnError: true,
      }),
    onSuccess: refreshMembers,
  });
  const error = addMutation.error ?? removeMutation.error;

  const renderPerson = (member: Member) => (
    <ListRow
      key={member.id}
      name={nameOf(member)}
      secondary={member.email}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Remove ${nameOf(member)} from this project`}
          show={canChange(member)}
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
        <CardTitle>People on this project</CardTitle>
        <CardDescription>
          Organization owners and admins already have access, so they are not listed. Add a member
          to let them open this project and work in it.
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
            const [people, others] = partition(
              members?.data.filter((member) => !isOrganizationAdmin(member)) ?? [],
              (member) => grantIdsOf(member).length > 0,
            );
            return (
              <div className="space-y-4">
                <List
                  items={members && people}
                  emptyMessage="No members added yet."
                  renderItem={renderPerson}
                />
                <div className="space-y-1.5">
                  <Label htmlFor="project-people-add">Add a member</Label>
                  <div className="flex gap-2">
                    <SearchableSelect
                      id="project-people-add"
                      value={selectedId}
                      onChange={setSelectedId}
                      options={others.filter(canChange).map((member) => ({
                        value: member.organizationUser.id,
                        label: `${nameOf(member)} · ${member.email}`,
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
