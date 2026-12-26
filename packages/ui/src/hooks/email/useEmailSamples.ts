/**
 * @atlas
 * @kind hook
 * @partOf feature:email
 * @uses primitive:ui
 */
import { describeFieldPath, lensScopeSurface, resolve, viewRoot } from '@inixiative/rules-builder';
import type { MePreviewEmailTemplateData } from '@template/sdk';
import { setValueAtPath } from '@template/shared/utils/setValueAtPath';
import type { draftsForOwner } from '@template/ui/hooks/email/EmailDraftsProvider';
import type { EmailTemplateLens } from '@template/ui/hooks/email/useEmailLens';
import { useLayoutEffect, useMemo } from 'react';
import { useStore } from 'zustand';

type Surface = Pick<EmailTemplateLens, 'source' | 'decoration'>;
type Samples = ReturnType<typeof draftsForOwner>['samples'];
type Data = NonNullable<MePreviewEmailTemplateData['body']['sampleData']>;
type Field = {
  path: string;
  label: string;
  kind: string;
  options?: readonly string[];
  readOnly: boolean;
};

const sampleFields = ({ source, decoration }: Surface) => {
  const view = resolve(source);
  const root = viewRoot(view);
  const { labels } = decoration;
  const { values, loops } = lensScopeSurface(view.lens, { labels });
  const fields: Field[] = [];
  for (const item of [...values, ...loops]) {
    const { path } = item;
    const slot = path.split('.')[0];
    if (!slot || !['recipient', 'sender', 'data', 'system'].includes(slot)) continue;
    const field = describeFieldPath(root, path, labels);
    if (!field) continue;
    const kind = 'kind' in item && !item.isList ? item.kind : 'array';
    const options = 'values' in item && !item.isList ? item.values : undefined;
    fields.push({
      path,
      kind,
      label: field.labels.join(' → '),
      options: kind === 'Boolean' ? ['true', 'false'] : options,
      readOnly: slot === 'system',
    });
  }
  return fields;
};

const sampleValue = ({ kind, path }: Field, text: string): unknown => {
  if (kind === 'Boolean') return text === 'true';
  if (['Int', 'Float'].includes(kind)) {
    const number = Number(text);
    if (!text.trim() || !Number.isFinite(number)) return;
    if (kind === 'Int' && !Number.isSafeInteger(number)) return;
    return number;
  }
  if (kind !== 'array' && kind !== 'Json') return text;
  try {
    const value: unknown = JSON.parse(text);
    if (kind === 'array') return Array.isArray(value) ? value : undefined;
    if (!path.includes('.') && (!value || typeof value !== 'object' || Array.isArray(value)))
      return;
    return value;
  } catch {
    return;
  }
};

const overrides = (fields: Field[], values: Record<string, string> | undefined) => {
  const sampleData: Data = {};
  const errors = new Set<string>();
  for (const field of fields) {
    const text = values?.[field.path];
    if (field.readOnly || text === undefined) continue;
    const value = sampleValue(field, text);
    if (value === undefined) {
      errors.add(field.path);
      continue;
    }
    setValueAtPath(sampleData, field.path, value);
  }
  return { sampleData: Object.keys(sampleData).length ? sampleData : undefined, errors };
};

export const useEmailSamples = (samples: Samples, id: string, surface: Surface) => {
  const edits = useStore(samples.store, (state) => state.get(id)?.edits);
  const { source, decoration } = surface;
  const scope = useMemo(() => JSON.stringify(source), [source]);
  const fields = useMemo(() => sampleFields({ source, decoration }), [source, decoration]);
  const values = edits?.scope === scope ? edits.values : undefined;
  useLayoutEffect(() => {
    if (edits && edits.scope !== scope) samples.clear(id);
  }, [samples, id, edits, scope]);
  const data = useMemo(() => overrides(fields, values), [fields, values]);
  return {
    fields,
    values,
    ...data,
    change: (path: string, text: string) =>
      samples.change(id, { scope: '', values: {} }, { scope, values: { ...values, [path]: text } }),
    reset: () => samples.clear(id),
  };
};
