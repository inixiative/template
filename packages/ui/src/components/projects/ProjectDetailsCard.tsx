/**
 * @atlas
 * @kind component
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { useQueryClient } from '@tanstack/react-query';
import type { ProjectUpdateData } from '@template/sdk';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@template/ui/components/primitives';
import { useOptimisticMutation } from '@template/ui/hooks';
import {
  type ProjectRecord,
  projectListQueryKeysForProject,
  projectReadQueryOptions,
  projectUpdateMutationFn,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';
import { useState } from 'react';

type ProjectDetailsCardProps = {
  projectId: string;
  project?: ProjectRecord;
  canManage: boolean;
};

export const ProjectDetailsCard = ({ projectId, project, canManage }: ProjectDetailsCardProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const [edits, setEdits] = useState<{ name?: string; description?: string }>({});
  const name = edits.name ?? project?.name ?? '';
  const description = edits.description ?? project?.description ?? '';
  const body = { name: name.trim(), description: description.trim() || null };
  const isDirty = Boolean(
    project && (body.name !== project.name || body.description !== (project.description ?? null)),
  );

  const updateMutation = useOptimisticMutation({
    mutationFn: projectUpdateMutationFn,
    targets: [
      {
        queryKey: projectReadQueryOptions(projectId).queryKey,
        optimisticUpdate: (cached, variables: Pick<ProjectUpdateData, 'path' | 'body'>) => {
          const loaded = cached as { data: ProjectRecord } | undefined;
          return loaded && { ...loaded, data: { ...loaded.data, ...variables.body } };
        },
      },
    ],
    mutationOptions: {
      onSuccess: () => {
        if (!project) return;
        for (const queryKey of projectListQueryKeysForProject(project, auth))
          void queryClient.invalidateQueries({ queryKey });
      },
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!project || !body.name || !canManage) return;
    updateMutation.mutate(
      { path: { id: projectId }, body },
      { onSuccess: () => setEdits((current) => (current === edits ? {} : current)) },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Project details</CardTitle>
        <CardDescription>Update this project&apos;s name and description.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="project-detail-name">Name</Label>
            <Input
              id="project-detail-name"
              type="text"
              value={name}
              disabled={!canManage}
              onChange={(event) => setEdits({ ...edits, name: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-detail-description">Description</Label>
            <Input
              id="project-detail-description"
              type="text"
              value={description}
              disabled={!canManage}
              onChange={(event) => setEdits({ ...edits, description: event.target.value })}
            />
          </div>
          {updateMutation.error ? (
            <p role="alert" className="text-sm text-destructive">
              {updateMutation.error.message}
            </p>
          ) : null}
          {updateMutation.isSuccess && !isDirty ? (
            <p role="status" className="text-sm text-muted-foreground">
              Project updated
            </p>
          ) : null}
          {canManage ? (
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                disabled={!body.name || !isDirty || updateMutation.isPending}
              >
                {updateMutation.isPending ? 'Saving…' : 'Save details'}
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              You do not have permission to edit this project.
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
};
