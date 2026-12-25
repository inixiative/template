/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import type { LinkedProjectsSummary } from '@template/ui/hooks/useLinkedProjects';
import { useAppStore } from '@template/ui/store';

export const LinkedProjects = ({ projects, total }: LinkedProjectsSummary) => {
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t pt-2.5">
      <span className="mr-1 text-xs text-muted-foreground">Linked projects:</span>
      {projects.map(({ projectIntegrationId, projectId, projectName }) => (
        <button
          key={projectIntegrationId}
          type="button"
          onClick={() =>
            navigateKeepingSearchParams(`/projects/${projectId}/integrations`, 'context')
          }
          className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Icon icon="lucide:folder-git-2" className="h-3 w-3 text-muted-foreground" />
          {projectName}
        </button>
      ))}
      {total > projects.length ? (
        <span className="text-xs text-muted-foreground">
          Showing first {projects.length} of {total}
        </span>
      ) : null}
    </div>
  );
};
