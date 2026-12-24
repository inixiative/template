/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  SlugInput,
  ThemeSelector,
} from '@template/ui/components';
import { useState } from 'react';

type Profile = { name: string; slug: string };

type ProfileFormCardProps = {
  profile?: { name: string | null; slug?: string };
  onSave?: (profile: Profile, options: { onSuccess: () => void }) => void;
  isSaving?: boolean;
  readOnlyMessage?: string;
  showThemeSelector?: boolean;
  isLoading?: boolean;
};

export const ProfileFormCard = ({
  profile,
  onSave,
  isSaving = false,
  readOnlyMessage,
  showThemeSelector = false,
  isLoading = false,
}: ProfileFormCardProps) => {
  const [edits, setEdits] = useState<Partial<Profile>>({});
  const name = edits.name ?? profile?.name ?? '';
  const slug = edits.slug ?? profile?.slug ?? '';
  const onSuccess = () => setEdits((current) => (current === edits ? {} : current));

  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4" isLoading={isLoading}>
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
        </CardContent>
      </Card>

      {showThemeSelector && (
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent>
            <ThemeSelector />
          </CardContent>
        </Card>
      )}
    </div>
  );
};
