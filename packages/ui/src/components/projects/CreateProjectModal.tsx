/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses none
 */
import { Modal } from '@template/ui/components/layout/Modal';
import { Button, Input, Label } from '@template/ui/components/primitives';
import type { ProjectCreateBody } from '@template/ui/lib/projectContextQueries';
import { useState } from 'react';

type CreateProjectModalProps = {
  scopeLabel: string;
  isPending: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (body: ProjectCreateBody) => void;
};

export const CreateProjectModal = ({
  scopeLabel,
  isPending,
  errorMessage,
  onClose,
  onSubmit,
}: CreateProjectModalProps) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const trimmedDescription = description.trim();
    onSubmit({
      name: trimmedName,
      ...(trimmedDescription ? { description: trimmedDescription } : {}),
    });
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
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="create-project-description">Description</Label>
          <Input
            id="create-project-description"
            type="text"
            placeholder="Optional summary"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim() || isPending}>
            {isPending ? 'Creating…' : 'Create project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
