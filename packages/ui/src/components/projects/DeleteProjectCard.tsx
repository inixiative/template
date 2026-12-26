/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives';
import { describeError } from '@template/ui/lib/describeError';
import {
  type ProjectRecord,
  projectDeleteMutationFn,
  projectListQueryKeysForProject,
  projectReadQueryOptions,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';

type DeleteProjectCardProps = { project: ProjectRecord; onDeleted: () => void };

export const DeleteProjectCard = ({ project, onDeleted }: DeleteProjectCardProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);

  const deleteMutation = useMutation({
    mutationFn: () => projectDeleteMutationFn({ path: { id: project.id } }),
    onSuccess: () => {
      for (const queryKey of projectListQueryKeysForProject(project, auth))
        void queryClient.invalidateQueries({ queryKey });
      void queryClient.invalidateQueries({
        queryKey: [{ _id: 'integrationReadManyProjectIntegrations' }],
      });
      onDeleted();
      queryClient.removeQueries({ queryKey: projectReadQueryOptions(project.id).queryKey });
    },
  });

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-base text-destructive">Delete project</CardTitle>
        <CardDescription>
          Deletes this project, its settings, and its integration links.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {deleteMutation.error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(deleteMutation.error).message}
          </p>
        ) : null}
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={deleteMutation.isPending}
          onClick={() => deleteMutation.mutate()}
          confirmation={
            <Confirmation
              title={`Delete ${project.name}?`}
              description="Its settings and integration links are deleted with it."
              confirmLabel="Delete project"
              variant="destructive"
            />
          }
        >
          {deleteMutation.isPending ? 'Deleting…' : 'Delete project'}
        </Button>
      </CardContent>
    </Card>
  );
};
