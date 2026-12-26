/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { defineLocalization, localizationSchema } from '@template/shared/localization';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { renderHook } from '@testing-library/react';

test('changing the requested content language refreshes nested fields and preserves English siblings', () => {
  const field = defineLocalization({
    id: 'example.field',
    locales: {
      en: { name: { label: 'Name', placeholder: 'Ada' } },
      fr: { name: { label: 'Nom' } },
    },
  });
  const hook = renderHook((locale: string) => useLocalization(field, locale), {
    initialProps: 'en',
  });
  expect(hook.result.current.name.label).toBe('Name');
  hook.rerender('fr-CA');
  expect(hook.result.current.name).toEqual({ label: 'Nom', placeholder: 'Ada' });
  hook.unmount();
});

test('every authored block has a unique ID across all apps and packages and ships English only', async () => {
  const root = resolve(import.meta.dir, '../../../..');
  const files = new Bun.Glob('{apps,packages}/*/{app,src}/**/*.localization.ts');
  const sources = new Map<string, string>();
  for await (const file of files.scan({ cwd: root, absolute: true })) {
    const definitions = await import(file);
    for (const [name, value] of Object.entries(definitions)) {
      const { id, locales } = localizationSchema.parse(value);
      const source = `${file}#${name}`;
      expect(sources.get(id), `Duplicate ${id} in ${source}`).toBeUndefined();
      sources.set(id, source);
      expect(Object.keys(locales)).toEqual(['en']);
    }
  }
  expect(sources.has('ui.pagination')).toBe(true);
  expect(sources.has('ui.searchableSelect')).toBe(true);
});
