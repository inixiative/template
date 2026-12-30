/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { useQueryClient } from '@tanstack/react-query';
import { polymorphicAxis, polymorphicPartyKey } from '@template/db/registries/falsePolymorphism';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EditorControls,
  Input,
  Label,
} from '@template/ui/components/primitives';
import { createOptimisticRecordTarget, useEditor, useOptimisticMutation } from '@template/ui/hooks';
import { describeError } from '@template/ui/lib/describeError';
import {
  type ProjectRecord,
  projectReadQueryOptions,
  projectToListQueryKeys,
  projectUpdateMutationFn,
} from '@template/ui/lib/projectContextQueries';
import { tenantContextToKey } from '@template/ui/lib/tenantContext';
import { type EditorDraftOf, type EditorKeyOf, useAppStore } from '@template/ui/store';
import { useMemo } from 'react';

type ProjectDetailsCardProps = {
  projectId: string;
  project?: ProjectRecord;
  canManage: boolean;
};

type ProjectUpdateVars = {
  path: { id: string };
  body: EditorDraftOf<'project'>;
  key: EditorKeyOf<'project'>;
};

const projectOwnerAxis = polymorphicAxis('Project', 'ownerModel');

export const ProjectDetailsCard = ({ projectId, project, canManage }: ProjectDetailsCardProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context);

  const ownerKey = useMemo(
    () =>
      (project
        ? polymorphicPartyKey(projectOwnerAxis, project as unknown as Record<string, unknown>)
        : null) ?? tenantContextToKey(context, auth.user?.id ?? null),
    [project, context, auth.user?.id],
  );
  const baseline = useMemo<EditorDraftOf<'project'>>(
    () => ({ name: project?.name ?? '', description: project?.description ?? '' }),
    [project?.name, project?.description],
  );
  const key = useMemo<EditorKeyOf<'project'>>(
    () => ({ ownerKey, id: projectId }),
    [ownerKey, projectId],
  );
  const editor = useEditor('project', key, baseline);

  const canSave = Boolean(project && editor.value.name.trim() && editor.isDirty);

  const updateMutation = useOptimisticMutation({
    mutationFn: ({ path, body: updateBody }: ProjectUpdateVars) =>
      projectUpdateMutationFn({ path, body: updateBody }),
    targets: [
      createOptimisticRecordTarget({ queryKey: projectReadQueryOptions(projectId).queryKey }),
    ],
    mutationOptions: {
      onSuccess: (response, variables) => {
        const saved = response.data;
        useAppStore
          .getState()
          .editors.project.markSaved(
            variables.key,
            { name: saved.name, description: saved.description ?? '' },
            variables.body,
          );
        for (const queryKey of projectToListQueryKeys(saved, auth))
          void queryClient.invalidateQueries({ queryKey });
      },
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!project || !editor.value.name.trim() || !canManage) return;
    updateMutation.mutate({
      path: { id: projectId },
      body: editor.value,
      key,
    });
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
              disabled={!canManage}
              {...editor.textField('name')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-detail-description">Description</Label>
            <Input
              id="project-detail-description"
              type="text"
              disabled={!canManage}
              {...editor.textField('description')}
            />
          </div>
          {updateMutation.error ? (
            <p role="alert" className="text-sm text-destructive">
              {describeError(updateMutation.error).message}
            </p>
          ) : null}
          {updateMutation.isSuccess && !editor.isDirty ? (
            <p role="status" className="text-sm text-muted-foreground">
              Project updated
            </p>
          ) : null}
          {canManage ? (
            <EditorControls
              editor={editor}
              submitLabel="Save details"
              submittingLabel="Saving…"
              isPending={updateMutation.isPending}
              canSave={canSave}
            />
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
