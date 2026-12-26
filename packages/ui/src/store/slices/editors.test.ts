/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { beforeEach, describe, expect, it } from 'bun:test';
import { EDITOR_DRAFT, type EditorKey, editorKey } from '@template/ui/store/editors/editorKey';
import type { EmailTemplateEditorDraft } from '@template/ui/store/types/editors';
import { createTestStore } from '@template/ui/test';

const ORGANIZATION_A = '01950000-0000-7000-8000-000000000001';
const ORGANIZATION_B = '01950000-0000-7000-8000-000000000002';
const ORGANIZATION_A_MEMBER = '01950000-0000-7000-8000-000000000003';
const TEMPLATE_1 = '01950000-0000-7000-8000-000000000011';

const templateDraft = (
  overrides?: Partial<EmailTemplateEditorDraft>,
): EmailTemplateEditorDraft => ({
  slug: 'welcome',
  name: 'Welcome',
  subject: 'Hello',
  mjml: '<mjml />',
  ...overrides,
});

describe('editorKey', () => {
  it('produces deterministic composite keys for drafts, records, owners, and sides', () => {
    const draftA = editorKey({ ownerId: ORGANIZATION_A, id: EDITOR_DRAFT });
    const draftB = editorKey({ ownerId: ORGANIZATION_B, id: EDITOR_DRAFT });
    const draftMember = editorKey({ ownerId: ORGANIZATION_A_MEMBER, id: EDITOR_DRAFT });
    const draftSource = editorKey({ ownerId: ORGANIZATION_A, id: EDITOR_DRAFT, side: 'source' });
    const draftTarget = editorKey({ ownerId: ORGANIZATION_A, id: EDITOR_DRAFT, side: 'target' });
    const recordA = editorKey({ ownerId: ORGANIZATION_A, id: TEMPLATE_1 });
    const literalDraftRecord = editorKey({ ownerId: ORGANIZATION_A, id: 'draft' });

    expect(draftA).toBe(editorKey({ ownerId: ORGANIZATION_A, id: EDITOR_DRAFT }));
    expect(
      new Set([draftA, draftB, draftMember, draftSource, draftTarget, recordA, literalDraftRecord])
        .size,
    ).toBe(7);
  });

  it('prevents collisions when side contains delimiters', () => {
    const first = editorKey({ ownerId: ORGANIZATION_A, id: 'a:b', side: 'c' });
    const second = editorKey({ ownerId: ORGANIZATION_A, id: 'a', side: 'b:c' });
    expect(first).not.toBe(second);
  });

  it('rejects empty ownerId, id, or side', () => {
    expect(() => editorKey({ ownerId: '   ', id: EDITOR_DRAFT })).toThrow();
    expect(() => editorKey({ ownerId: ORGANIZATION_A, id: '' })).toThrow();
    expect(() => editorKey({ ownerId: ORGANIZATION_A, id: EDITOR_DRAFT, side: ' ' })).toThrow();
  });
});

describe('editors slice', () => {
  let store: ReturnType<typeof createTestStore>;
  const recordKey: EditorKey = { ownerId: ORGANIZATION_A, id: TEMPLATE_1 };
  const draftKey: EditorKey = { ownerId: ORGANIZATION_A, id: EDITOR_DRAFT };

  const entryFor = (key: EditorKey) =>
    store.getState().editors.emailTemplate.records[editorKey(key)];

  beforeEach(() => {
    store = createTestStore();
  });

  it('opens clean entries, preserves history on clean refetches, and preserves dirty edits on reopen', () => {
    const { open, update, undo } = store.getState().editors.emailTemplate;
    open(recordKey, templateDraft());
    const opened = entryFor(recordKey);
    expect(opened?.isDirty).toBe(false);
    expect(opened?.present).toEqual(templateDraft());

    // Reopening with identical baseline is a no-op (keeps object reference)
    open(recordKey, templateDraft());
    expect(entryFor(recordKey)).toBe(opened);

    // Clean entry adopts a newer server baseline while keeping undo history intact
    open(recordKey, templateDraft({ subject: 'Updated on server' }));
    expect(entryFor(recordKey)?.present.subject).toBe('Updated on server');
    expect(entryFor(recordKey)?.past).toEqual([templateDraft()]);
    expect(entryFor(recordKey)?.isDirty).toBe(false);

    undo(recordKey);
    expect(entryFor(recordKey)?.present.subject).toBe('Hello');
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // Dirty entry keeps unsaved edits when server baseline refreshes
    update(recordKey, { subject: 'Local edit' });
    open(recordKey, templateDraft({ subject: 'Server refresh' }));
    expect(entryFor(recordKey)?.present.subject).toBe('Local edit');
    expect(entryFor(recordKey)?.baseline.subject).toBe('Server refresh');
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // If the server baseline converges to the user's edits, isDirty clears
    open(recordKey, templateDraft({ subject: 'Local edit' }));
    expect(entryFor(recordKey)?.isDirty).toBe(false);
  });

  it('tracks undo/redo history, clears future on new edits, and derives isDirty accurately', () => {
    const { open, update, undo, redo } = store.getState().editors.emailTemplate;
    expect(() => update(recordKey, { subject: 'No open' })).toThrow(/before calling open/);

    open(recordKey, templateDraft({ subject: 'v0', mjml: 'body0' }));
    update(recordKey, { subject: 'v0' }); // identical value is a no-op
    expect(entryFor(recordKey)?.past).toHaveLength(0);

    update(recordKey, { subject: 'v1' });
    update(recordKey, { subject: 'v2' });
    expect(entryFor(recordKey)?.past).toHaveLength(2);
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    undo(recordKey);
    expect(entryFor(recordKey)?.present.subject).toBe('v1');
    expect(entryFor(recordKey)?.future).toHaveLength(1);
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    undo(recordKey);
    expect(entryFor(recordKey)?.present.subject).toBe('v0');
    expect(entryFor(recordKey)?.past).toHaveLength(0);
    expect(entryFor(recordKey)?.isDirty).toBe(false);

    // Boundary undo is a no-op
    undo(recordKey);
    expect(entryFor(recordKey)?.present.subject).toBe('v0');

    redo(recordKey);
    expect(entryFor(recordKey)?.present.subject).toBe('v1');
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // New edit drops redo branch
    update(recordKey, { subject: 'v1b' });
    expect(entryFor(recordKey)?.future).toHaveLength(0);

    // Editing back to baseline clears isDirty
    update(recordKey, { subject: 'v0' });
    expect(entryFor(recordKey)?.isDirty).toBe(false);
  });

  it('coalesces typing with replace: true, pops duplicate top-of-past, and preserves undone states', () => {
    const { open, update, undo, redo } = store.getState().editors.emailTemplate;
    const empty = templateDraft({ subject: '', mjml: '' });
    open(draftKey, empty);

    // Start a burst with a normal update, then coalesce follow-up keystrokes with replace: true
    update(draftKey, { subject: 'H' });
    update(draftKey, { subject: 'He' }, { replace: true });
    update(draftKey, { subject: 'Hello' }, { replace: true });

    expect(entryFor(draftKey)?.past).toEqual([empty]);
    expect(entryFor(draftKey)?.present.subject).toBe('Hello');

    // Backspacing back to the pre-burst snapshot pops the duplicate top of past (no no-op undo)
    update(draftKey, { subject: '' }, { replace: true });
    expect(entryFor(draftKey)?.past).toEqual([]);
    expect(entryFor(draftKey)?.future).toEqual([]);
    expect(entryFor(draftKey)?.isDirty).toBe(false);

    // After undo (future non-empty), replace: true does not overwrite the undone snapshot
    update(draftKey, { subject: 'A' });
    update(draftKey, { subject: 'B' });
    undo(draftKey);
    expect(entryFor(draftKey)?.present.subject).toBe('A');
    update(draftKey, { subject: 'C' }, { replace: true });
    expect(entryFor(draftKey)?.past).toEqual([empty, { ...empty, subject: 'A' }]);
    undo(draftKey);
    expect(entryFor(draftKey)?.present.subject).toBe('A');
    redo(draftKey);
    expect(entryFor(draftKey)?.present.subject).toBe('C');
  });

  it('treats reset as undoable and preserves undo/redo history across markSaved', () => {
    const { open, update, reset, markSaved, undo, redo } = store.getState().editors.emailTemplate;
    const initial = templateDraft({ subject: 'v0', mjml: 'b0' });
    open(recordKey, initial);
    update(recordKey, { subject: 'v1' });

    // Reset reverts to baseline as an undoable transition
    reset(recordKey);
    expect(entryFor(recordKey)?.present).toEqual(initial);
    expect(entryFor(recordKey)?.isDirty).toBe(false);
    expect(entryFor(recordKey)?.past).toEqual([
      initial,
      templateDraft({ subject: 'v1', mjml: 'b0' }),
    ]);

    // Repeating reset when already at baseline is a no-op
    const afterReset = entryFor(recordKey);
    reset(recordKey);
    expect(entryFor(recordKey)).toBe(afterReset);

    // Cmd+Z recovers from an accidental reset
    undo(recordKey);
    expect(entryFor(recordKey)?.present.subject).toBe('v1');
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // Saving preserves past so Cmd+Z steps back past the save and flips isDirty back to true
    const savedV1 = templateDraft({ subject: 'v1', mjml: 'b0' });
    markSaved(recordKey, savedV1);
    expect(entryFor(recordKey)?.baseline).toEqual(savedV1);
    expect(entryFor(recordKey)?.isDirty).toBe(false);
    expect(entryFor(recordKey)?.past).toEqual([initial]);

    undo(recordKey);
    expect(entryFor(recordKey)?.present).toEqual(initial);
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    redo(recordKey);
    expect(entryFor(recordKey)?.present).toEqual(savedV1);
    expect(entryFor(recordKey)?.isDirty).toBe(false);

    // Save with concurrent typing + server normalization pushes previous present onto past
    update(recordKey, { subject: 'v2', mjml: 'b1' });
    const submitted = entryFor(recordKey)?.present;
    update(recordKey, { subject: 'v3-while-saving' });
    const preSavePresent = entryFor(recordKey)?.present;

    const savedNormalized = templateDraft({ subject: 'v2', mjml: 'b1-normalized' });
    markSaved(recordKey, savedNormalized, submitted);
    expect(entryFor(recordKey)?.baseline).toEqual(savedNormalized);
    expect(entryFor(recordKey)?.present).toEqual({
      ...savedNormalized,
      subject: 'v3-while-saving',
    });
    expect(entryFor(recordKey)?.isDirty).toBe(true);
    expect(entryFor(recordKey)?.past.at(-1)).toEqual(preSavePresent);

    // Undoing an optional field while saving omits the key rather than leaving locale: undefined
    update(recordKey, { subject: 'v2', mjml: 'b1-normalized', locale: 'en' });
    const withOptional = entryFor(recordKey)?.present;
    undo(recordKey);
    update(recordKey, { subject: 'v2', mjml: 'b1-normalized' });
    markSaved(recordKey, savedNormalized, withOptional);
    expect(Object.hasOwn(entryFor(recordKey)?.present ?? {}, 'locale')).toBe(false);
    expect(entryFor(recordKey)?.isDirty).toBe(false);
  });

  it('ignores markSaved after an entry was removed or cleared', () => {
    const { open, update, remove, markSaved } = store.getState().editors.emailTemplate;
    open(recordKey, templateDraft({ subject: 'v0', mjml: 'b0' }));
    update(recordKey, { subject: 'v1' });
    remove(recordKey);

    markSaved(recordKey, templateDraft({ subject: 'v1', mjml: 'b0' }));
    expect(entryFor(recordKey)).toBeUndefined();
  });

  it('supports emailTemplate, emailComponent, and segment namespaces and clears all atomically on logout', async () => {
    const draftOrganizationB: EditorKey = { ownerId: ORGANIZATION_B, id: EDITOR_DRAFT };
    const { emailTemplate, emailComponent, segment } = store.getState().editors;

    emailTemplate.open(draftKey, templateDraft({ subject: '', mjml: '' }));
    emailTemplate.update(draftKey, { subject: 'Organization A draft' });
    emailTemplate.open(draftOrganizationB, templateDraft({ subject: '', mjml: '' }));
    emailTemplate.update(draftOrganizationB, { subject: 'Organization B draft' });

    emailComponent.open(draftKey, { slug: 'header', mjml: '<mj-section />' });
    emailComponent.update(draftKey, { mjml: '<mj-section><mj-column /></mj-section>' });

    segment.open(draftKey, { name: 'VIP', type: 'dynamic', conditions: { all: [] } });
    segment.update(draftKey, { name: 'VIP Customers' });

    // Switching tenant context preserves owner-keyed drafts across every namespace
    store.getState().tenant.switchToUserContext();
    expect(entryFor(draftKey)?.present.subject).toBe('Organization A draft');
    expect(entryFor(draftOrganizationB)?.present.subject).toBe('Organization B draft');
    expect(store.getState().editors.emailComponent.records[editorKey(draftKey)]?.isDirty).toBe(
      true,
    );
    expect(store.getState().editors.segment.records[editorKey(draftKey)]?.present.name).toBe(
      'VIP Customers',
    );

    // Logout clears all editor namespaces in one step
    await store.getState().auth.logout();
    expect(Object.keys(store.getState().editors.emailTemplate.records)).toHaveLength(0);
    expect(Object.keys(store.getState().editors.emailComponent.records)).toHaveLength(0);
    expect(Object.keys(store.getState().editors.segment.records)).toHaveLength(0);
  });
});
