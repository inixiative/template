/**
 * @atlas
 * @kind page
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import type { HydratedRecord } from '@template/db';
import { Page } from '@template/ui/components/layout/Page';
import { Badge, Button, CardSkeleton } from '@template/ui/components/primitives';
import { DeleteProjectCard } from '@template/ui/components/projects/DeleteProjectCard';
import { ProjectDetailsCard } from '@template/ui/components/projects/ProjectDetailsCard';
import {
  ProjectIntegrationsSection,
  type ProjectIntegrationsSectionProps,
} from '@template/ui/components/projects/ProjectIntegrationsSection';
import { ProjectMembersCard } from '@template/ui/components/projects/ProjectMembersCard';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useLoadedData } from '@template/ui/hooks';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';
import {
  type ProjectRecord,
  projectReadQueryOptions,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';
import { useMemo } from 'react';

export type ProjectDetailView = 'settings' | 'integrations';

export type ProjectDetailPageProps = {
  projectId: string;
  view?: ProjectDetailView;
  renderProjectIntegrationResources?: ProjectIntegrationsSectionProps['renderProjectIntegrationResources'];
  onNavigateBack?: () => void;
  onSelectView?: (view: ProjectDetailView) => void;
};

type ProjectSettingsViewProps = {
  projectId: string;
  project?: ProjectRecord;
  onDeleted: () => void;
};

const ProjectSettingsView = ({ projectId, project, onDeleted }: ProjectSettingsViewProps) => {
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const hydratedProject = useMemo(
    () =>
      project &&
      hydrateSettingTargetForPermissions(
        'Project',
        project as unknown as Record<string, unknown>,
        auth,
        tenantContext,
      ),
    [project, auth, tenantContext],
  );
  const canOnProject = (action: 'manage' | 'delete') =>
    Boolean(hydratedProject && permissions.check('project', hydratedProject, action));
  const organizationId = project?.ownerModel === 'Organization' ? project.organizationId : null;

  return (
    <div className="space-y-6">
      <ProjectDetailsCard
        key={projectId}
        projectId={projectId}
        project={project}
        canManage={canOnProject('manage')}
      />
      {organizationId && permissions.check('organization', { id: organizationId }, 'manage') ? (
        <ProjectMembersCard projectId={projectId} organizationId={organizationId} />
      ) : null}
      {project ? (
        <SettingTreeView
          target={{
            model: 'Project',
            id: project.id,
            record: project as unknown as HydratedRecord,
          }}
        />
      ) : (
        <CardSkeleton />
      )}
      {project && canOnProject('delete') ? (
        <DeleteProjectCard project={project} onDeleted={onDeleted} />
      ) : null}
    </div>
  );
};

export const ProjectDetailPage = ({
  projectId,
  view = 'settings',
  renderProjectIntegrationResources,
  onNavigateBack,
  onSelectView,
}: ProjectDetailPageProps) => {
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const projectQuery = projectReadQueryOptions(projectId);
  const project = useLoadedData(projectQuery)?.data;
  const hydratedProject = useMemo(
    () =>
      project &&
      hydrateSettingTargetForPermissions(
        'Project',
        project as unknown as Record<string, unknown>,
        auth,
        tenantContext,
      ),
    [project, auth, tenantContext],
  );
  const canReadIntegrations = Boolean(
    hydratedProject && permissions.check('project', hydratedProject, 'readIntegrations'),
  );

  const handleBack = () => {
    if (onNavigateBack) {
      onNavigateBack();
      return;
    }
    navigateKeepingSearchParams('/projects', 'context');
  };

  const handleSelectView = (nextView: ProjectDetailView) => {
    if (onSelectView) {
      onSelectView(nextView);
      return;
    }
    navigateKeepingSearchParams(`/projects/${projectId}/${nextView}`, 'context');
  };

  const renderIntegrationsView = (loadedProject?: ProjectRecord) => {
    if (!loadedProject) return <CardSkeleton />;
    if (!canReadIntegrations) {
      return (
        <p role="alert" className="text-sm text-muted-foreground">
          You do not have permission to view integrations for this project.
        </p>
      );
    }
    return (
      <ProjectIntegrationsSection
        project={loadedProject}
        renderProjectIntegrationResources={renderProjectIntegrationResources}
      />
    );
  };

  return (
    <Page
      title={
        project ? (
          <span className="inline-flex items-center gap-2.5">
            <span>{project.name}</span>
            <Badge variant="outline" className="text-xs font-normal">
              {ownerModelLabel(project.ownerModel)}
            </Badge>
          </span>
        ) : (
          'Project'
        )
      }
      description={project?.description ?? undefined}
      actions={
        <Button type="button" variant="outline" size="sm" onClick={handleBack}>
          <Icon icon="lucide:arrow-left" className="mr-1.5 h-4 w-4" />
          Back to projects
        </Button>
      }
    >
      <nav aria-label="Project sections" className="flex items-center gap-2 border-b pb-3">
        <Button
          type="button"
          variant={view === 'settings' ? 'default' : 'ghost'}
          size="sm"
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={() => handleSelectView('settings')}
        >
          <Icon icon="lucide:sliders-horizontal" className="mr-1.5 h-4 w-4" />
          Settings
        </Button>
        {(!project || canReadIntegrations) && (
          <Button
            type="button"
            variant={view === 'integrations' ? 'default' : 'ghost'}
            size="sm"
            aria-current={view === 'integrations' ? 'page' : undefined}
            onClick={() => handleSelectView('integrations')}
          >
            <Icon icon="lucide:plug" className="mr-1.5 h-4 w-4" />
            Integrations
          </Button>
        )}
      </nav>

      <Skeleton
        query={projectQuery}
        errorMessage="This project could not be loaded or you do not have permission to view it."
      >
        {(loaded) =>
          view === 'settings' ? (
            <ProjectSettingsView
              projectId={projectId}
              project={loaded?.data}
              onDeleted={handleBack}
            />
          ) : (
            renderIntegrationsView(loaded?.data)
          )
        }
      </Skeleton>
    </Page>
  );
};
