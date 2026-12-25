/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import type { HydratedRecord } from '@template/db';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import type {
  IntegrationSummaryRecord,
  ProjectIntegrationRecord,
  ProjectRecord,
} from '@template/ui/lib/projectContextQueries';
import type { ReactNode } from 'react';

type ProjectIntegrationResourcesSlotArgs = {
  project: ProjectRecord;
  projectIntegration: ProjectIntegrationRecord;
  integration?: IntegrationSummaryRecord;
};

export type RenderProjectIntegrationResources = (
  args: ProjectIntegrationResourcesSlotArgs,
) => ReactNode;

type ProjectIntegrationDetailsProps = ProjectIntegrationResourcesSlotArgs & {
  displayName?: string;
  renderResources?: RenderProjectIntegrationResources;
};

export const ProjectIntegrationDetails = ({
  project,
  projectIntegration,
  integration,
  displayName,
  renderResources,
}: ProjectIntegrationDetailsProps) => {
  const { id } = projectIntegration;
  const resourcesTestId = `project-integration-resources-${id}`;
  return (
    <div className="mt-4 space-y-4 border-t pt-4" data-testid={`project-integration-details-${id}`}>
      <SettingTreeView
        target={{
          model: 'ProjectIntegration',
          id,
          record: {
            ...projectIntegration,
            project,
            ...(integration ? { integration } : {}),
          } as unknown as HydratedRecord,
          integrationProvider: integration?.provider ?? undefined,
        }}
        title={displayName && `${displayName} settings`}
      />

      {renderResources ? (
        <div data-testid={resourcesTestId}>
          {renderResources({ project, projectIntegration, integration })}
        </div>
      ) : (
        <Card data-testid={resourcesTestId}>
          <CardHeader>
            <CardTitle className="text-base">Resources</CardTitle>
            <CardDescription>Integration resources attached to {project.name}.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              No resources configured for this integration yet.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
