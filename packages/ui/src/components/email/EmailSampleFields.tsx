/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */

import { readOwnPath } from '@inixiative/json-rules';
import type { EmailTemplatePreview } from '@template/sdk';
import { emailPreviewDrawer } from '@template/ui/components/email/EmailPreviewDrawer.localization';
import { Button } from '@template/ui/components/primitives/Button';
import { Input } from '@template/ui/components/primitives/Input';
import { Label } from '@template/ui/components/primitives/Label';
import { Select } from '@template/ui/components/primitives/Select';
import type { useEmailSamples } from '@template/ui/hooks/email/useEmailSamples';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { useId } from 'react';

type Props = {
  sample: ReturnType<typeof useEmailSamples>;
  error?: string;
  defaults?: EmailTemplatePreview['sampleDefaults'];
};

const displayValue = (value: unknown, json: boolean) => {
  if (value === undefined) return '';
  if (json) return JSON.stringify(value, null, 2);
  return String(value ?? '');
};

export const EmailSampleFields = ({ sample, defaults, error }: Props) => {
  const copy = useLocalization(emailPreviewDrawer);
  const prefix = useId();
  const { fields, values, errors, change, reset } = sample;
  return (
    <section aria-label={copy.sample} className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-muted-foreground">{copy.note}</p>
        <Button type="button" size="sm" variant="outline" disabled={!values} onClick={reset}>
          {copy.reset}
        </Button>
      </div>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      {errors.size > 0 && (
        <p className="text-sm text-destructive" role="alert">
          {copy.invalid}
        </p>
      )}
      {!fields.length && <p className="text-sm">{copy.unavailable}</p>}
      {fields.map(({ path, kind, label, options, readOnly }) => {
        const json = kind === 'Json' || kind === 'array';
        const id = prefix + path;
        const value = values?.[path] ?? displayValue(readOwnPath(defaults, path), json);
        const update = (text: string) => change(path, text);
        const control = { id, value, disabled: readOnly, 'aria-invalid': errors.has(path) };
        return (
          <div key={path} className="grid gap-2">
            <Label htmlFor={id} className="break-words">
              {label}
            </Label>
            {json && (
              <textarea
                {...control}
                rows={4}
                spellCheck={false}
                placeholder={kind === 'array' ? '[]' : '{}'}
                className="w-full rounded-md border bg-background px-3 py-2 font-mono text-sm focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
                onChange={(event) => update(event.currentTarget.value)}
              />
            )}
            {!json && options && options.length > 0 && (
              <Select
                {...control}
                options={options.map((option) => ({ label: option, value: option }))}
                placeholder="—"
                onChange={update}
              />
            )}
            {!json && !options?.length && (
              <Input
                {...control}
                onChange={(event) => update(event.currentTarget.value)}
                className="aria-invalid:border-destructive"
              />
            )}
            {readOnly && <span className="text-xs text-muted-foreground">{copy.system}</span>}
            {json && (
              <span className="text-xs text-muted-foreground">
                {kind === 'array' ? copy.array : copy.object}
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
};
