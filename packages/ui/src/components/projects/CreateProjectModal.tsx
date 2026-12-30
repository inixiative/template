/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import { Modal } from '@template/ui/components/layout/Modal';
import { EditorControls, Input, Label } from '@template/ui/components/primitives';
import { useEditor } from '@template/ui/hooks/useEditor';
import type { ProjectCreateBody } from '@template/ui/lib/projectContextQueries';
import { EDITOR_DRAFT } from '@template/ui/store';

type CreateProjectModalProps = {
  ownerKey: string;
  scopeLabel: string;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (body: ProjectCreateBody) => void;
};

export const CreateProjectModal = ({
  ownerKey,
  scopeLabel,
  isPending,
  errorMessage,
  onClose,
  onSubmit,
}: CreateProjectModalProps) => {
  const editor = useEditor('project', { ownerKey, id: EDITOR_DRAFT });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor.value.name.trim()) return;
    onSubmit(editor.value);
  };

  return (
    <Modal isOpen onClose={onClose} isSaving={isPending} title={`New project (${scopeLabel})`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="create-project-name">Project name</Label>
          <Input
            id="create-project-name"
            type="text"
            required
            placeholder="e.g. Core API"
            {...editor.textField('name')}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="create-project-description">Description</Label>
          <Input
            id="create-project-description"
            type="text"
            placeholder="Optional summary"
            {...editor.textField('description')}
          />
        </div>
        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
        <EditorControls
          editor={editor}
          showReset={false}
          submitLabel="Create project"
          submittingLabel="Creating…"
          isPending={isPending}
          canSave={Boolean(editor.value.name.trim())}
          onCancel={onClose}
        />
      </form>
    </Modal>
  );
};
