/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import type { QueryKey, UseQueryOptions } from '@tanstack/react-query';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
  SlugInput,
} from '@template/ui/components';
import { useState } from 'react';

type Profile = { name: string; slug: string };

type ProfileFormProps = {
  profile?: { name: string | null; slug?: string };
  onSave?: (profile: Profile, options: { onSuccess: () => void }) => void;
  isSaving?: boolean;
  readOnlyMessage?: string;
};

const ProfileForm = ({ profile, onSave, isSaving = false, readOnlyMessage }: ProfileFormProps) => {
  const [edits, setEdits] = useState<Partial<Profile>>({});
  const name = edits.name ?? profile?.name ?? '';
  const slug = edits.slug ?? profile?.slug ?? '';
  const onSuccess = () => setEdits((current) => (current === edits ? {} : current));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          value={name}
          onChange={(e) => setEdits({ ...edits, name: e.target.value })}
          placeholder="Name"
          disabled={!onSave}
        />
      </div>

      {onSave && (
        <>
          <div className="space-y-2">
            <Label htmlFor="slug">Slug</Label>
            <SlugInput
              id="slug"
              value={slug}
              onChange={(value) => setEdits({ ...edits, slug: value })}
              placeholder="my-slug"
            />
          </div>
          <Button onClick={() => onSave({ name, slug }, { onSuccess })} disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save Changes'}
          </Button>
        </>
      )}

      {readOnlyMessage && <p className="text-sm text-muted-foreground">{readOnlyMessage}</p>}
    </div>
  );
};

type ProfileFormCardProps<TQueryFnData, TQueryKey extends QueryKey> = Omit<
  ProfileFormProps,
  'profile'
> & {
  query: UseQueryOptions<TQueryFnData, Error, { data?: ProfileFormProps['profile'] }, TQueryKey>;
};

export const ProfileFormCard = <TQueryFnData, TQueryKey extends QueryKey>({
  query,
  ...form
}: ProfileFormCardProps<TQueryFnData, TQueryKey>) => (
  <Card>
    <CardHeader>
      <CardTitle>Profile Information</CardTitle>
    </CardHeader>
    <CardContent>
      <Skeleton query={query}>
        {(profile) => <ProfileForm {...form} profile={profile?.data} />}
      </Skeleton>
    </CardContent>
  </Card>
);
