/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button, Input, Label, Modal, SlugInput } from '@template/ui/components';
import { useDebounce, useValidateUniqueness } from '@template/ui/hooks';
import { memo, useState } from 'react';

const SlugAvailabilityIcon = ({
  isChecking,
  isAvailable,
}: {
  isChecking: boolean;
  isAvailable: boolean;
}) => {
  if (isChecking)
    return <Icon icon="lucide:loader-2" className="h-4 w-4 animate-spin text-muted-foreground" />;
  if (isAvailable) return <Icon icon="lucide:circle-check" className="h-4 w-4 text-green-600" />;
  return <Icon icon="lucide:alert-circle" className="h-4 w-4 text-destructive" />;
};

export const CreateOrganizationModal = memo(
  ({
    isOpen,
    onClose,
    onSubmit,
  }: {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (name: string, slug: string) => void;
  }) => {
    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [slugTouched, setSlugTouched] = useState(false);

    const debouncedSlug = useDebounce(slug, 300);
    const { isAvailable, isChecking } = useValidateUniqueness(
      'organization',
      'slug',
      debouncedSlug,
    );

    const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newName = e.target.value;
      setName(newName);

      if (!slugTouched) {
        const autoSlug = newName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        setSlug(autoSlug);
      }
    };

    const handleSlugChange = (value: string) => {
      setSlugTouched(true);
      setSlug(value);
    };

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();

      const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
      if (!slugRegex.test(slug)) {
        return;
      }

      if (isChecking || !isAvailable) {
        return;
      }

      if (name.trim() && slug.trim()) {
        onSubmit(name, slug);
        setName('');
        setSlug('');
        setSlugTouched(false);
      }
    };

    return (
      <Modal isOpen={isOpen} onClose={onClose} title="Create Organization">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Organization Name</Label>
            <Input
              id="name"
              type="text"
              value={name}
              onChange={handleNameChange}
              placeholder="Enter organization name"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="slug">Slug</Label>
            <div className="relative">
              <SlugInput
                id="slug"
                value={slug}
                onChange={handleSlugChange}
                className="font-mono text-sm pr-10"
                placeholder="organization-slug"
              />
              {slug && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  <SlugAvailabilityIcon isChecking={isChecking} isAvailable={isAvailable} />
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Used in URLs. Lowercase letters, numbers, and hyphens only.
            </p>
            {slug && !isAvailable && !isChecking && (
              <p className="text-xs text-destructive mt-1">This slug is already taken</p>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || !slug.trim() || !isAvailable || isChecking}
            >
              Create
            </Button>
          </div>
        </form>
      </Modal>
    );
  },
);
