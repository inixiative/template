/**
 * @atlas
 * @kind page
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { List, ListRow, Skeleton, SkeletonText, TenantOwnerTabs } from '@template/ui/components';
import { Page } from '@template/ui/components/layout/Page';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Pagination,
} from '@template/ui/components/primitives';
import { CreateProjectModal } from '@template/ui/components/projects/CreateProjectModal';
import { useHasTenantMembership, usePaginatedData, usePermissions } from '@template/ui/hooks';
import {
  authenticatedContextToMembershipOwnerModel,
  authenticatedContextToOwnerColumns,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { describeError } from '@template/ui/lib/describeError';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import {
  type ProjectCreateBody,
  type ProjectRecord,
  projectContextQueries,
} from '@template/ui/lib/projectContextQueries';
import { EDITOR_DRAFT, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useMemo, useState } from 'react';

type ProjectOwnerSectionProps = {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
  sectionKey: string;
  title: string;
  description: string;
  onOpenProject: (project: ProjectRecord) => void;
};

const ProjectOwnerSection = ({
  context,
  ownerModel,
  sectionKey,
  title,
  description,
  onOpenProject,
}: ProjectOwnerSectionProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const { ownerKey } = usePermissions('project', undefined, ownerModel);

  const queries = useMemo(
    () => projectContextQueries(context, { ownerModel }),
    [context, ownerModel],
  );
  const paginatedProjects = usePaginatedData(queries.readMany);

  const canCreate = useMemo(() => {
    const syntheticCandidate = {
      id: '',
      ...authenticatedContextToOwnerColumns(context, auth.user?.id ?? null, ownerModel),
    };
    const hydrated = hydrateSettingTargetForPermissions(
      'Project',
      syntheticCandidate,
      auth,
      context,
    );
    return permissions.check('project', hydrated, 'create');
  }, [ownerModel, auth, context, permissions]);

  const createMutation = useMutation({
    mutationFn: (body: ProjectCreateBody) => queries.create.mutationFn({ body }),
    onSuccess: () => {
      useAppStore.getState().editors.project.remove({ ownerKey, id: EDITOR_DRAFT });
      setCreateError(null);
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: queries.readMany.queryKey });
    },
    onError: (err) => {
      setCreateError(describeError(err).message);
    },
  });

  return (
    <section data-testid={`projects-section-${sectionKey}`}>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1">
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {canCreate ? (
            <Button
              type="button"
              size="sm"
              aria-label={`New project in ${title}`}
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              <Icon icon="lucide:plus" className="mr-1.5 h-4 w-4" />
              New project
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton query={paginatedProjects.query}>
            {(projects) => (
              <List
                items={projects?.data}
                emptyMessage="No projects yet."
                skeletonItem={
                  <ListRow
                    name={<SkeletonText width="12rem" />}
                    secondary={<SkeletonText width="16rem" />}
                    actions={<OpenProjectButton />}
                  />
                }
                renderItem={(project) => (
                  <ListRow
                    key={project.id}
                    name={project.name}
                    secondary={project.description}
                    actions={<OpenProjectButton onOpen={() => onOpenProject(project)} />}
                  />
                )}
              />
            )}
          </Skeleton>
          {paginatedProjects.pagination && <Pagination {...paginatedProjects.pagination} />}
        </CardContent>
      </Card>

      {isCreateOpen ? (
        <CreateProjectModal
          ownerKey={ownerKey}
          scopeLabel={title}
          isPending={createMutation.isPending}
          errorMessage={createError}
          onClose={() => setCreateOpen(false)}
          onSubmit={(body) => createMutation.mutate(body)}
        />
      ) : null}
    </section>
  );
};

export type ProjectsPageProps = {
  onOpenProject?: (project: ProjectRecord) => void;
};

const OpenProjectButton = ({ onOpen }: { onOpen?: () => void }) => (
  <Button type="button" variant="outline" size="sm" onClick={onOpen}>
    Open
    <Icon icon="lucide:arrow-right" className="ml-1.5 h-4 w-4" />
  </Button>
);

export const ProjectsPage = ({ onOpenProject }: ProjectsPageProps = {}) => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context) ?? undefined;

  const handleOpenProject = (project: ProjectRecord) => {
    if (onOpenProject) {
      onOpenProject(project);
      return;
    }
    navigateKeepingSearchParams(`/projects/${project.id}/settings`, 'context');
  };

  return (
    <Page
      title="Projects"
      description="Manage projects, their settings, and connected integrations"
    >
      {tenant ? (
        <TenantOwnerTabs
          tenantLabel={`${tenant.name}'s projects`}
          memberLabel={`Yours in ${tenant.name}`}
          hasMembership={hasMembership}
          renderTenant={() => (
            <ProjectOwnerSection
              key={tenant.id}
              context={context}
              sectionKey="tenant"
              title={`${tenant.name}'s projects`}
              description={`Projects shared across ${tenant.name}.`}
              onOpenProject={handleOpenProject}
            />
          )}
          renderMember={() => (
            <ProjectOwnerSection
              key={tenant.id}
              context={context}
              ownerModel={membershipOwnerModel}
              sectionKey="member"
              title={`Yours in ${tenant.name}`}
              description={`Projects owned by you within ${tenant.name}.`}
              onOpenProject={handleOpenProject}
            />
          )}
        />
      ) : (
        <ProjectOwnerSection
          context={context}
          sectionKey="user"
          title="Personal"
          description="Projects owned by your personal account."
          onOpenProject={handleOpenProject}
        />
      )}
    </Page>
  );
};
