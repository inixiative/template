/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect, test } from 'bun:test';
import { makeEditorDrafts } from '@template/ui/store/editors/makeEditorDrafts';

const saved = { subject: 'Hello', mjml: '<mj-text>Hello</mj-text>' };
const title = { subject: 'Updated' };

test('ten drafts stay independent across selection, owner changes, revert and Clear', () => {
  const first = makeEditorDrafts<typeof saved>();
  const otherOwner = makeEditorDrafts<typeof saved>();
  for (let i = 0; i < 10; i++) first.change(String(i), saved, { subject: String(i) });
  otherOwner.change('1', saved, title);
  expect(first.store.getState().size).toBe(10);
  first.clear('0');
  first.change('1', saved, { subject: saved.subject });
  expect(first.store.getState().size).toBe(8);
  expect(first.store.getState().get('4')?.edits).toEqual({ subject: '4' });
  expect(otherOwner.store.getState().get('1')?.edits).toEqual(title);
});

test('only the accepted fields clear, including when someone restores the old value during Save', async () => {
  const drafts = makeEditorDrafts<typeof saved>();
  const response = Promise.withResolvers<typeof saved>();
  const submitted = { ...title, mjml: 'new markup' };
  drafts.change('a', saved, submitted);
  const save = drafts.submit('a', saved, () => response.promise);
  drafts.clear('a');
  let calls = 0;
  await drafts.submit('a', saved, async () => {
    calls++;
    return saved;
  });
  expect(calls).toBe(0);
  drafts.change('a', saved, { subject: saved.subject });
  expect(drafts.store.getState().get('a')?.pending).toEqual(submitted);
  drafts.change('b', saved, title);
  response.resolve(submitted);
  await save;
  expect(drafts.store.getState().get('a')?.edits).toEqual({ subject: saved.subject });
  expect(drafts.store.getState().get('b')?.edits).toEqual(title);
});

test('a rejected save preserves later edits for retry and removes reverted fields', async () => {
  const drafts = makeEditorDrafts<typeof saved>();
  drafts.change('a', saved, title);
  const response = Promise.withResolvers<typeof saved>();
  const save = drafts.submit('a', saved, () => response.promise);
  drafts.change('a', saved, { subject: saved.subject, mjml: 'corrected' });
  response.reject(new Error('invalid'));
  await save;
  expect(drafts.store.getState().get('a')).toEqual({ edits: { mjml: 'corrected' }, failed: true });
  await drafts.submit('a', saved, async (changes) => ({ ...saved, ...changes }));
  expect(drafts.store.getState().has('a')).toBe(false);
});

for (const result of ['success', 'failure']) {
  test(`a late ${result} after a session reset cannot settle a replacement save`, async () => {
    const drafts = makeEditorDrafts<typeof saved>();
    drafts.change('a', saved, title);
    const old = Promise.withResolvers<typeof saved>();
    const first = drafts.submit('a', saved, () => old.promise);
    drafts.reset();
    drafts.change('a', saved, title);
    const current = Promise.withResolvers<typeof saved>();
    const second = drafts.submit('a', saved, () => current.promise);
    const before = drafts.store.getState().get('a');
    if (result === 'success') old.resolve({ ...saved, ...title });
    else old.reject(new Error('late'));
    await first;
    expect(drafts.store.getState().get('a')).toBe(before);
    current.resolve({ ...saved, ...title });
    await second;
    expect(drafts.store.getState().size).toBe(0);
  });
}
