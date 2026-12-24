/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { ProfileFormCard } from '@template/ui/components/settings/ProfileFormCard';
import { useState } from 'react';

type Profile = { name: string; slug: string };

type ProfileFormProps = {
  profile?: Profile;
  isLoading: boolean;
  isSaving: boolean;
  onSave: (profile: Profile, options: { onSuccess: () => void }) => void;
};

export const ProfileForm = ({ profile, isLoading, isSaving, onSave }: ProfileFormProps) => {
  const [edits, setEdits] = useState<Partial<Profile>>({});
  const name = edits.name ?? profile?.name ?? '';
  const slug = edits.slug ?? profile?.slug ?? '';

  return (
    <ProfileFormCard
      isLoading={isLoading}
      name={name}
      onNameChange={(value) => setEdits({ ...edits, name: value })}
      slug={slug}
      onSlugChange={(value) => setEdits({ ...edits, slug: value })}
      showSlug
      onSave={() => onSave({ name, slug }, { onSuccess: () => setEdits({}) })}
      isSaving={isSaving}
    />
  );
};
