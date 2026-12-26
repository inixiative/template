/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import { Icon } from '@iconify/react';
import { emailModes } from '@template/ui/components/email/EmailModes.localization';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Label } from '@template/ui/components/primitives/Label';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import type { EmailBlock, EmailBlockField } from '@template/ui/lib/email/emailBlockTypes';

type Props = {
  block: EmailBlock;
  openSource: () => void;
  remove: () => void;
  change: (field: EmailBlockField, value: string) => void;
};
export const EmailBlockFields = ({ block, openSource, remove, change }: Props) => {
  const copy = useLocalization(emailModes);
  return (
    <div className="w-full space-y-3 border-t px-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Button type="button" size="sm" variant="outline" onClick={openSource}>
          {copy.editSource}
        </Button>
        {block.fields && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 gap-1 px-2 text-xs text-destructive"
            onClick={() => remove()}
          >
            <Icon icon="lucide:trash-2" />
            {copy.remove}
          </Button>
        )}
      </div>
      {!block.fields && <p className="text-sm text-muted-foreground">{copy.protected}</p>}
      {block.fields &&
        (Object.keys(block.fields) as EmailBlockField[]).map((field) => {
          const value = block.fields?.[field]?.value;
          const update = (text: string) => change(field, text);
          return (
            <Label className="grid gap-2" key={field}>
              {copy[field]}
              {field === 'content' ? (
                <textarea
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm font-normal leading-5"
                  rows={3}
                  value={value}
                  onChange={(event) => update(event.currentTarget.value)}
                />
              ) : (
                <Input
                  className="font-normal"
                  value={value}
                  onChange={(event) => update(event.currentTarget.value)}
                />
              )}
            </Label>
          );
        })}
    </div>
  );
};
