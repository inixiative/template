/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  Checkbox,
  ExpirySelect,
  Input,
  PasswordInput,
  Select,
} from '@template/ui/components/primitives';
import { useEditor } from '@template/ui/hooks/useEditor';
import { DAY_MS, HOUR_MS } from '@template/ui/lib/expiry';
import { tokenExpiryPresets } from '@template/ui/lib/tokens/tokenExpiry';
import {
  EDITOR_REGISTRY,
  type EditorName,
  editorEmptyDraft,
  useAppStore,
} from '@template/ui/store';
import { EDITOR_DRAFT, type EditorKey, editorKey } from '@template/ui/store/editors/editorKey';
import {
  DEFAULT_EDITOR_COALESCE_MS,
  DEFAULT_EDITOR_MAX_VERSIONS,
  makeEditorSlice,
} from '@template/ui/store/editors/makeEditorSlice';
import type { EmailTemplateEditorDraft } from '@template/ui/store/types/editors';
import { createTestStore } from '@template/ui/test';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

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
  it('produces deterministic composite keys for drafts, records, owners, and parties', () => {
    const draftA = editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT });
    const draftB = editorKey({ ownerKey: ORGANIZATION_B, id: EDITOR_DRAFT });
    const draftMember = editorKey({ ownerKey: ORGANIZATION_A_MEMBER, id: EDITOR_DRAFT });
    const draftSource = editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, party: 'source' });
    const draftTarget = editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, party: 'target' });
    const recordA = editorKey({ ownerKey: ORGANIZATION_A, id: TEMPLATE_1 });
    const literalDraftRecord = editorKey({ ownerKey: ORGANIZATION_A, id: 'draft' });

    expect(draftA).toBe(editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT }));
    expect(
      new Set([draftA, draftB, draftMember, draftSource, draftTarget, recordA, literalDraftRecord])
        .size,
    ).toBe(7);
  });

  it('prevents collisions when party contains delimiters', () => {
    const first = editorKey({ ownerKey: ORGANIZATION_A, id: 'a:b', party: 'c' });
    const second = editorKey({ ownerKey: ORGANIZATION_A, id: 'a', party: 'b:c' });
    expect(first).not.toBe(second);
  });

  it('rejects empty ownerKey, id, or party', () => {
    expect(() => editorKey({ ownerKey: '   ', id: EDITOR_DRAFT })).toThrow();
    expect(() => editorKey({ ownerKey: ORGANIZATION_A, id: '' })).toThrow();
    expect(() => editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, party: ' ' })).toThrow();
  });

  it('normalizes discriminator pairs deterministically like cacheKey and keeps null distinct from undefined', () => {
    const aFirst = editorKey({
      ownerKey: ORGANIZATION_A,
      id: EDITOR_DRAFT,
      discriminator: { provider: 'slack', familyId: 'fam-1', ignored: undefined },
    });
    const bFirst = editorKey({
      ownerKey: ORGANIZATION_A,
      id: EDITOR_DRAFT,
      discriminator: { familyId: 'fam-1', provider: 'slack' },
    });
    const customProvider = editorKey({
      ownerKey: ORGANIZATION_A,
      id: EDITOR_DRAFT,
      discriminator: { provider: null },
    });
    const bare = editorKey({
      ownerKey: ORGANIZATION_A,
      id: EDITOR_DRAFT,
      discriminator: { provider: undefined },
    });
    const revisionKey = editorKey({
      ownerKey: ORGANIZATION_A,
      id: TEMPLATE_1,
      party: 'target',
      discriminator: { updatedAt: '2026-12-30T01:00:00.000Z' },
    });

    expect(aFirst).toBe(bFirst);
    expect(bare).toBe(editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT }));
    expect(new Set([aFirst, customProvider, bare, revisionKey]).size).toBe(4);
    expect(() =>
      editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, discriminator: { ' ': 'x' } }),
    ).toThrow();
    expect(() =>
      editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, discriminator: { type: '   ' } }),
    ).toThrow();
  });
});

describe('editors slice', () => {
  let store: ReturnType<typeof createTestStore>;
  const recordKey: EditorKey<'owner'> = { ownerKey: ORGANIZATION_A, id: TEMPLATE_1 };
  const draftKey: EditorKey<'owner'> = { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT };

  const entryFor = (key: EditorKey<'owner'>) =>
    store.getState().editors.emailTemplate.records[editorKey(key)];

  beforeEach(() => {
    store = createTestStore();
  });

  it('creates entries lazily on first real edit and requires baseline when absent', () => {
    const { update } = store.getState().editors.emailTemplate;
    expect(entryFor(recordKey)).toBeUndefined();
    expect(() => update(recordKey, { subject: 'Missing baseline' })).toThrow(/options\.baseline/);

    const initial = templateDraft();
    // No-op edit identical to baseline does not pollute Zustand
    update(recordKey, { subject: 'Hello' }, { baseline: initial, now: 1_000 });
    expect(entryFor(recordKey)).toBeUndefined();

    // First real edit creates versions: [baseline, next] at index 1 with savedIndex 0
    update(recordKey, { subject: 'Edited' }, { baseline: initial, now: 1_000 });
    const entry = entryFor(recordKey);
    expect(entry?.versions).toEqual([initial, templateDraft({ subject: 'Edited' })]);
    expect(entry?.index).toBe(1);
    expect(entry?.savedIndex).toBe(0);
    expect(entry?.isDirty).toBe(true);
  });

  it('moves cursor on undo/redo and rewrites forward history when editing from an earlier position', () => {
    const { update, undo, redo } = store.getState().editors.emailTemplate;
    const v0 = templateDraft({ subject: 'v0', mjml: 'b0' });

    update(recordKey, { subject: 'v1' }, { baseline: v0, now: 0 });
    update(recordKey, { subject: 'v2' }, { now: DEFAULT_EDITOR_COALESCE_MS });
    update(recordKey, { subject: 'v3' }, { now: DEFAULT_EDITOR_COALESCE_MS * 2 });

    expect(entryFor(recordKey)?.versions.map((v) => v.subject)).toEqual(['v0', 'v1', 'v2', 'v3']);
    expect(entryFor(recordKey)?.index).toBe(3);

    undo(recordKey);
    expect(entryFor(recordKey)?.index).toBe(2);
    expect(entryFor(recordKey)?.versions[2]?.subject).toBe('v2');
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    undo(recordKey);
    undo(recordKey);
    expect(entryFor(recordKey)?.index).toBe(0);
    expect(entryFor(recordKey)?.isDirty).toBe(false);

    // Boundary undo is a no-op
    undo(recordKey);
    expect(entryFor(recordKey)?.index).toBe(0);

    redo(recordKey);
    expect(entryFor(recordKey)?.index).toBe(1);
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // Editing at index 1 erases forward history (v2, v3) and appends v1b
    update(recordKey, { subject: 'v1b' }, { now: DEFAULT_EDITOR_COALESCE_MS * 3 });
    expect(entryFor(recordKey)?.versions.map((v) => v.subject)).toEqual(['v0', 'v1', 'v1b']);
    expect(entryFor(recordKey)?.index).toBe(2);
  });

  it('coalesces rapid edits within 5s checkpoints, pops duplicate tip, and honors commit: true', () => {
    const { update, undo } = store.getState().editors.emailTemplate;
    const empty = templateDraft({ subject: '', mjml: '' });

    update(draftKey, { subject: 'H' }, { baseline: empty, now: 1_000 });
    update(draftKey, { subject: 'He' }, { now: 2_500 });
    update(draftKey, { subject: 'Hello' }, { now: 5_999 });
    expect(entryFor(draftKey)?.versions.map((v) => v.subject)).toEqual(['', 'Hello']);
    expect(entryFor(draftKey)?.index).toBe(1);

    // Crossing the 5s window since versionStartedAt (1_000 + 5_000 = 6_000) starts a new version
    update(draftKey, { subject: 'Hello world' }, { now: 6_000 });
    expect(entryFor(draftKey)?.versions.map((v) => v.subject)).toEqual([
      '',
      'Hello',
      'Hello world',
    ]);
    expect(entryFor(draftKey)?.index).toBe(2);

    // Editing back to previous version within the coalesce window pops the redundant tip
    update(draftKey, { subject: 'Hello' }, { now: 7_000 });
    expect(entryFor(draftKey)?.versions.map((v) => v.subject)).toEqual(['', 'Hello']);
    expect(entryFor(draftKey)?.index).toBe(1);

    // commit: true always creates a distinct checkpoint immediately
    update(draftKey, { subject: 'Hello!' }, { now: 7_100, commit: true });
    expect(entryFor(draftKey)?.versions.map((v) => v.subject)).toEqual(['', 'Hello', 'Hello!']);
    expect(entryFor(draftKey)?.index).toBe(2);

    undo(draftKey);
    expect(entryFor(draftKey)?.index).toBe(1);
  });

  it('saves positions with markSaved, resets to saved or target position, and handles branched reset', () => {
    const { update, markSaved, reset, undo, redo } = store.getState().editors.emailTemplate;
    const v0 = templateDraft({ subject: 'v0', mjml: 'b0' });

    update(recordKey, { subject: 'v1' }, { baseline: v0, now: 0 });
    update(recordKey, { subject: 'v2' }, { now: 10_000 });

    // Saving at index 2 marks savedIndex = 2 without wiping versions[0..1]
    const savedV2 = templateDraft({ subject: 'v2', mjml: 'b0' });
    markSaved(recordKey, savedV2);
    expect(entryFor(recordKey)?.savedIndex).toBe(2);
    expect(entryFor(recordKey)?.isDirty).toBe(false);
    expect(entryFor(recordKey)?.versions).toHaveLength(3);

    // Editing right after a save (even within 5s) never overwrites savedIndex
    update(recordKey, { subject: 'v3' }, { now: 10_500 });
    expect(entryFor(recordKey)?.versions.map((v) => v.subject)).toEqual(['v0', 'v1', 'v2', 'v3']);
    expect(entryFor(recordKey)?.savedIndex).toBe(2);
    expect(entryFor(recordKey)?.index).toBe(3);

    // Default reset jumps cursor to savedIndex (2), keeping v3 reachable via redo
    reset(recordKey);
    expect(entryFor(recordKey)?.index).toBe(2);
    expect(entryFor(recordKey)?.isDirty).toBe(false);
    redo(recordKey);
    expect(entryFor(recordKey)?.index).toBe(3);
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // Explicit reset(key, toIndex) jumps directly to any valid position
    reset(recordKey, 0);
    expect(entryFor(recordKey)?.index).toBe(0);
    expect(entryFor(recordKey)?.isDirty).toBe(true);
    expect(() => reset(recordKey, 99)).toThrow(RangeError);

    // Undoing past savedIndex (at index 0) and branching invalidates savedIndex
    update(recordKey, { subject: 'v0-branch' }, { now: 20_000 });
    expect(entryFor(recordKey)?.versions.map((v) => v.subject)).toEqual(['v0', 'v0-branch']);
    expect(entryFor(recordKey)?.savedIndex).toBeNull();
    expect(entryFor(recordKey)?.isDirty).toBe(true);

    // Resetting after savedIndex was pruned appends baseline and sets savedIndex to the new tip
    reset(recordKey);
    expect(entryFor(recordKey)?.versions.map((v) => v.subject)).toEqual(['v0', 'v0-branch', 'v2']);
    expect(entryFor(recordKey)?.index).toBe(2);
    expect(entryFor(recordKey)?.savedIndex).toBe(2);
    expect(entryFor(recordKey)?.isDirty).toBe(false);

    // Undo after branched reset still steps back to v0-branch
    undo(recordKey);
    expect(entryFor(recordKey)?.index).toBe(1);
    expect(entryFor(recordKey)?.isDirty).toBe(true);
  });

  it('reconciles markSaved with concurrent edits, server normalization, and omitted optional fields', () => {
    const { update, markSaved, undo, remove } = store.getState().editors.emailTemplate;
    const v0 = templateDraft({ subject: 'v0', mjml: 'b0' });

    update(recordKey, { subject: 'v1', mjml: 'b1' }, { baseline: v0, now: 0 });
    const submitted = entryFor(recordKey)?.versions[1];
    update(recordKey, { subject: 'v2-while-saving' }, { now: 10_000 });

    const saved = templateDraft({ subject: 'v1', mjml: 'b1-normalized' });
    markSaved(recordKey, saved, submitted, 15_000);
    const entry = entryFor(recordKey);
    expect(entry?.baseline).toEqual(saved);
    expect(entry?.versions[entry.index]).toEqual({ ...saved, subject: 'v2-while-saving' });
    expect(entry?.isDirty).toBe(true);
    expect(entry?.savedIndex).toBeNull();

    // Optional field undone while save is in flight is omitted rather than set to undefined
    update(recordKey, { subject: 'v1', mjml: 'b1-normalized', locale: 'en' }, { now: 20_000 });
    const withOptional = entryFor(recordKey)?.versions[entryFor(recordKey)?.index ?? 0];
    undo(recordKey);
    update(recordKey, { subject: 'v1', mjml: 'b1-normalized' }, { now: 30_000 });
    markSaved(recordKey, saved, withOptional, 35_000);
    const afterOptionalSave = entryFor(recordKey);
    expect(
      Object.hasOwn(afterOptionalSave?.versions[afterOptionalSave.index] ?? {}, 'locale'),
    ).toBe(false);
    expect(afterOptionalSave?.isDirty).toBe(false);

    // Late markSaved after remove does not resurrect the entry
    remove(recordKey);
    markSaved(recordKey, saved);
    expect(entryFor(recordKey)).toBeUndefined();
  });

  it('caps version history at maxVersions (default 500) and shifts index and savedIndex', () => {
    expect(DEFAULT_EDITOR_MAX_VERSIONS).toBe(500);
    const cappedStore = createTestStore();
    cappedStore.setState((state) => ({
      editors: {
        ...state.editors,
        emailTemplate: makeEditorSlice(
          'emailTemplate',
          EDITOR_REGISTRY.emailTemplate,
          cappedStore.setState,
          cappedStore.getState,
          { coalesceMs: 0, maxVersions: 4 },
        ),
      },
    }));

    const { update, markSaved } = cappedStore.getState().editors.emailTemplate;
    const v0 = templateDraft({ subject: 'v0' });
    update(recordKey, { subject: 'v1' }, { baseline: v0, now: 1 });
    markSaved(recordKey, templateDraft({ subject: 'v1' }));
    update(recordKey, { subject: 'v2' }, { now: 2 });
    update(recordKey, { subject: 'v3' }, { now: 3 });
    // At capacity (4): [v0, v1(saved), v2, v3]
    let entry = cappedStore.getState().editors.emailTemplate.records[editorKey(recordKey)];
    expect(entry?.versions.map((v) => v.subject)).toEqual(['v0', 'v1', 'v2', 'v3']);
    expect(entry?.savedIndex).toBe(1);

    // 5th version drops v0 and shifts savedIndex 1 -> 0
    update(recordKey, { subject: 'v4' }, { now: 4 });
    entry = cappedStore.getState().editors.emailTemplate.records[editorKey(recordKey)];
    expect(entry?.versions.map((v) => v.subject)).toEqual(['v1', 'v2', 'v3', 'v4']);
    expect(entry?.index).toBe(3);
    expect(entry?.savedIndex).toBe(0);

    // 6th version pins v1 (saved) at index 0 and drops the oldest unsaved version (v2) instead
    update(recordKey, { subject: 'v5' }, { now: 5 });
    entry = cappedStore.getState().editors.emailTemplate.records[editorKey(recordKey)];
    expect(entry?.versions.map((v) => v.subject)).toEqual(['v1', 'v3', 'v4', 'v5']);
    expect(entry?.index).toBe(3);
    expect(entry?.savedIndex).toBe(0);
    expect(entry?.baseline.subject).toBe('v1');

    // Subsequent versions keep v1 pinned at index 0 while shifting newer versions around it
    update(recordKey, { subject: 'v6' }, { now: 6 });
    entry = cappedStore.getState().editors.emailTemplate.records[editorKey(recordKey)];
    expect(entry?.versions.map((v) => v.subject)).toEqual(['v1', 'v4', 'v5', 'v6']);
    expect(entry?.index).toBe(3);
    expect(entry?.savedIndex).toBe(0);

    // Resetting after overflow still jumps cleanly to the pinned saved version at index 0
    cappedStore.getState().editors.emailTemplate.reset(recordKey);
    entry = cappedStore.getState().editors.emailTemplate.records[editorKey(recordKey)];
    expect(entry?.index).toBe(0);
    expect(entry?.versions[0]?.subject).toBe('v1');
    expect(entry?.isDirty).toBe(false);
  });

  it('registers every EDITOR_REGISTRY namespace, isolates inquiry parties, and clears all atomically on logout', async () => {
    const draftOrganizationB: EditorKey<'owner'> = { ownerKey: ORGANIZATION_B, id: EDITOR_DRAFT };
    const { editors } = store.getState();

    // Every registered namespace exists on the slice
    for (const name of Object.keys(EDITOR_REGISTRY) as EditorName[]) {
      expect(editors[name]).toBeDefined();
    }

    editors.emailTemplate.update(
      draftKey,
      { subject: 'Organization A draft' },
      { baseline: templateDraft({ subject: '', mjml: '' }), now: 1 },
    );
    editors.emailTemplate.update(
      draftOrganizationB,
      { subject: 'Organization B draft' },
      { baseline: templateDraft({ subject: '', mjml: '' }), now: 1 },
    );
    editors.emailComponent.update(
      draftKey,
      { mjml: '<mj-section><mj-column /></mj-section>' },
      { baseline: { slug: 'header', mjml: '<mj-section />' }, now: 1 },
    );
    editors.segment.update(
      draftKey,
      { name: 'VIP Customers' },
      { baseline: { name: 'VIP', type: 'dynamic', conditions: { all: [] } }, now: 1 },
    );
    editors.project.update(draftKey, { name: 'Launch' }, { baseline: { name: '' }, now: 1 });
    editors.token.update(
      draftKey,
      { name: 'CI token', full: false },
      { baseline: { name: '' }, now: 1 },
    );

    // Inquiry drafts isolate source vs target parties under the same ownerKey and inquiry id
    const sourceInquiryKey = { ownerKey: ORGANIZATION_A, id: TEMPLATE_1, party: 'source' as const };
    const targetInquiryKey = { ownerKey: ORGANIZATION_A, id: TEMPLATE_1, party: 'target' as const };
    editors.inquiry.update(
      sourceInquiryKey,
      { status: 'sent' },
      {
        baseline: { type: 'inviteOrganizationUser', targetModel: 'User', status: 'draft' },
        now: 1,
      },
    );
    editors.inquiryResolution.update(
      targetInquiryKey,
      { explanation: 'Approved with note' },
      { baseline: { expectedUpdatedAt: null, status: 'approved' }, now: 1 },
    );
    expect(store.getState().editors.inquiry.records[editorKey(sourceInquiryKey)]?.isDirty).toBe(
      true,
    );
    expect(
      store.getState().editors.inquiryResolution.records[editorKey(targetInquiryKey)]?.isDirty,
    ).toBe(true);
    // Invalid inquiry party name fails compile-time check
    const checkInvalidParty = () =>
      store.getState().editors.inquiry.undo({
        ownerKey: ORGANIZATION_A,
        id: TEMPLATE_1,
        // @ts-expect-error 'sender' is not in PolymorphicPartyOf<'Inquiry'> ('source' | 'target')
        party: 'sender',
      });
    expect(typeof checkInvalidParty).toBe('function');

    // Switching tenant context preserves owner-keyed drafts across every namespace
    store.getState().tenant.switchToUserContext();
    expect(entryFor(draftKey)?.versions[1]?.subject).toBe('Organization A draft');
    expect(entryFor(draftOrganizationB)?.versions[1]?.subject).toBe('Organization B draft');
    expect(store.getState().editors.emailComponent.records[editorKey(draftKey)]?.isDirty).toBe(
      true,
    );
    const segmentEntry = store.getState().editors.segment.records[editorKey(draftKey)];
    expect(segmentEntry?.versions[segmentEntry.index]?.name).toBe('VIP Customers');

    // Logout clears every registered editor namespace in one step
    await store.getState().auth.logout();
    for (const name of Object.keys(EDITOR_REGISTRY) as EditorName[]) {
      expect(Object.keys(store.getState().editors[name].records)).toHaveLength(0);
    }
  });

  it('rejects secret/sensitive fields recursively on update and markSaved', () => {
    const { integration, token } = store.getState().editors;
    const integrationKey: EditorKey<'owner'> = { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT };

    // Nested secret inside integration.configuration is rejected
    expect(() =>
      integration.update(
        integrationKey,
        { configuration: { endpoint: 'https://example.test', apiKey: 'sk-secret' } },
        { baseline: { name: 'OpenAI' } },
      ),
    ).toThrow(/configuration\.apiKey.*secret\/sensitive/);

    // Secret inside an array element is rejected
    expect(() =>
      integration.update(
        integrationKey,
        { configuration: { entries: [{ clientSecret: 's3cr3t' }] } },
        { baseline: { name: 'OAuth' } },
      ),
    ).toThrow(/configuration\.entries\[0\]\.clientSecret.*secret\/sensitive/);

    // Secret in baseline is rejected
    expect(() =>
      integration.update(
        integrationKey,
        { name: 'Renamed' },
        { baseline: { name: 'Initial', configuration: { password: 'pw' } } },
      ),
    ).toThrow(/configuration\.password.*secret\/sensitive/);

    // SENSITIVE_FIELDS[Token] ('keyHash') and declared secretFields ('rawKey') are rejected
    expect(() =>
      token.update(
        integrationKey,
        { name: 'Deploy', keyHash: 'hash' } as unknown as Parameters<typeof token.update>[1],
        { baseline: { name: '' } },
      ),
    ).toThrow(/keyHash.*secret\/sensitive/);

    // Secret returned to markSaved is rejected too
    integration.update(integrationKey, { name: 'Clean' }, { baseline: { name: '' } });
    expect(() =>
      integration.markSaved(integrationKey, {
        name: 'Clean',
        configuration: { accessToken: 'tok' },
      }),
    ).toThrow(/configuration\.accessToken.*secret\/sensitive/);

    // Non-plain objects (class instances, Map, Set, custom prototypes) cannot bypass secret checks
    class SecretBox {
      apiKey = 'sk-class';
    }
    expect(() =>
      integration.update(
        integrationKey,
        { configuration: { box: new SecretBox() } },
        { baseline: { name: 'Clean' } },
      ),
    ).toThrow(/configuration\.box\.apiKey.*secret\/sensitive/);

    expect(() =>
      integration.update(
        integrationKey,
        { configuration: { map: new Map([['apiKey', 'sk-map']]) } },
        { baseline: { name: 'Clean' } },
      ),
    ).toThrow(/configuration\.map\.apiKey.*secret\/sensitive/);

    expect(() =>
      integration.update(
        integrationKey,
        { configuration: { set: new Set([{ password: 'pw' }]) } },
        { baseline: { name: 'Clean' } },
      ),
    ).toThrow(/configuration\.set\[0\]\.password.*secret\/sensitive/);

    const customProto = Object.create(
      { protoProp: 1 },
      { apiKey: { value: 'sk-p', enumerable: true } },
    );
    expect(() =>
      integration.update(
        integrationKey,
        customProto as unknown as Parameters<typeof integration.update>[1],
        { baseline: { name: 'Clean' } },
      ),
    ).toThrow(/apiKey.*secret\/sensitive/);
  });
});

describe('useEditor', () => {
  afterEach(() => {
    cleanup();
    useAppStore.getState().editors.clearAll();
  });

  it('reads baseline without touching Zustand until first edit, then supports undo/redo/reset', () => {
    const key: EditorKey<'owner'> = { ownerKey: ORGANIZATION_A, id: TEMPLATE_1 };
    const baseline = templateDraft({ subject: 'Initial' });

    const Harness = () => {
      const editor = useEditor('emailTemplate', key, baseline);
      return (
        <div>
          <span data-testid="subject">{editor.value.subject}</span>
          <span data-testid="dirty">{String(editor.isDirty)}</span>
          <span data-testid="pos">
            {editor.index}/{editor.versionCount}
          </span>
          <button
            type="button"
            onClick={() => editor.update({ subject: 'Changed' }, { commit: true })}
          >
            Edit
          </button>
          <button type="button" onClick={editor.undo} disabled={!editor.canUndo}>
            Undo
          </button>
          <button type="button" onClick={editor.redo} disabled={!editor.canRedo}>
            Redo
          </button>
          <button type="button" onClick={() => editor.reset()}>
            Reset
          </button>
        </div>
      );
    };

    render(<Harness />);
    expect(screen.getByTestId('subject').textContent).toBe('Initial');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
    // Untouched record never entered Zustand
    expect(Object.keys(useAppStore.getState().editors.emailTemplate.records)).toHaveLength(0);

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Edit' })));
    expect(screen.getByTestId('subject').textContent).toBe('Changed');
    expect(screen.getByTestId('dirty').textContent).toBe('true');
    expect(screen.getByTestId('pos').textContent).toBe('1/2');
    expect(Object.keys(useAppStore.getState().editors.emailTemplate.records)).toHaveLength(1);

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Undo' })));
    expect(screen.getByTestId('subject').textContent).toBe('Initial');
    expect(screen.getByTestId('dirty').textContent).toBe('false');

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Redo' })));
    expect(screen.getByTestId('subject').textContent).toBe('Changed');
    expect(screen.getByTestId('dirty').textContent).toBe('true');

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Reset' })));
    expect(screen.getByTestId('subject').textContent).toBe('Initial');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
  });

  it('binds textField, valueField, and checkboxField cleanly across form primitives while PasswordInput rejects them', () => {
    const key = { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT } as const;
    const baseline = { name: 'API token', role: 'viewer' as const, full: false };

    const TokenForm = () => {
      const editor = useEditor('token', key, baseline);
      return (
        <div>
          <Input aria-label="Token name" {...editor.textField('name')} />
          <Select
            aria-label="Token role"
            options={[
              { value: 'viewer', label: 'Viewer' },
              { value: 'member', label: 'Member' },
            ]}
            {...editor.valueField('role')}
            value={editor.value.role ?? ''}
          />
          <Checkbox aria-label="Full access" {...editor.checkboxField('full')} />
        </div>
      );
    };

    render(<TokenForm />);
    fireEvent.change(screen.getByLabelText('Token name'), { target: { value: 'Deploy key' } });
    fireEvent.change(screen.getByLabelText('Token role'), { target: { value: 'member' } });
    fireEvent.click(screen.getByLabelText('Full access'));

    const entry = useAppStore.getState().editors.token.records[editorKey(key)];
    expect(entry?.versions[entry.index]).toEqual({
      name: 'Deploy key',
      role: 'member',
      full: true,
    });

    const BrokenSecretForm = () => {
      const editor = useEditor('token', key, baseline);
      // @ts-expect-error textField refuses string-literal union/enum fields like role
      const _invalidEnumTextField = () => editor.textField('role');
      void _invalidEnumTextField;
      // @ts-expect-error PasswordInput refuses Zustand editor bindings
      return <PasswordInput aria-label="Secret" {...editor.textField('name')} />;
    };
    expect(() => render(<BrokenSecretForm />)).toThrow(
      /PasswordInput cannot bind to Zustand editor state/,
    );
  });

  it('defaults EDITOR_DRAFT to registered emptyDraft when baseline is omitted', () => {
    const key = { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT } as const;

    const DraftHarness = () => {
      const editor = useEditor('project', key);
      return (
        <div>
          <span data-testid="name">{editor.value.name}</span>
          <span data-testid="dirty">{String(editor.isDirty)}</span>
          <button type="button" onClick={() => editor.update({ name: 'Core API' })}>
            Set name
          </button>
          <button type="button" onClick={() => editor.update({ name: '' })}>
            Clear name
          </button>
        </div>
      );
    };

    render(<DraftHarness />);
    expect(screen.getByTestId('name').textContent).toBe('');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
    expect(editorEmptyDraft('project', { name: 'Preset' })).toEqual({
      name: 'Preset',
      description: '',
    });

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Set name' })));
    expect(screen.getByTestId('name').textContent).toBe('Core API');
    expect(screen.getByTestId('dirty').textContent).toBe('true');

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Clear name' })));
    expect(screen.getByTestId('name').textContent).toBe('');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
  });

  it('syncs clean saved entries to a newer refreshed server baseline while preserving dirty drafts and pre-refetch saves', () => {
    const key = { ownerKey: ORGANIZATION_A, id: TEMPLATE_1 } as const;

    const RecordHarness = ({ baseline }: { baseline: { name: string; description: string } }) => {
      const editor = useEditor('project', key, baseline);
      return (
        <div>
          <span data-testid="name">{editor.value.name}</span>
          <span data-testid="dirty">{String(editor.isDirty)}</span>
          <span data-testid="canUndo">{String(editor.canUndo)}</span>
          <button
            type="button"
            onClick={() => editor.update({ name: 'Saved v2' }, { commit: true })}
          >
            Edit v2
          </button>
          <button
            type="button"
            onClick={() => editor.markSaved({ name: 'Saved v2', description: 'Desc' })}
          >
            Mark saved
          </button>
          <button
            type="button"
            onClick={() => editor.update({ name: 'Local dirty' }, { commit: true })}
          >
            Edit dirty
          </button>
        </div>
      );
    };

    const { rerender } = render(
      <RecordHarness baseline={{ name: 'Initial', description: 'Desc' }} />,
    );
    act(() => fireEvent.click(screen.getByRole('button', { name: 'Edit v2' })));
    act(() => fireEvent.click(screen.getByRole('button', { name: 'Mark saved' })));
    expect(screen.getByTestId('name').textContent).toBe('Saved v2');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
    expect(screen.getByTestId('canUndo').textContent).toBe('true');

    rerender(<RecordHarness baseline={{ name: 'Saved v2', description: 'Desc' }} />);
    expect(screen.getByTestId('name').textContent).toBe('Saved v2');
    expect(screen.getByTestId('canUndo').textContent).toBe('true');

    rerender(<RecordHarness baseline={{ name: 'Remote v3', description: 'Remote desc' }} />);
    expect(screen.getByTestId('name').textContent).toBe('Remote v3');
    expect(screen.getByTestId('dirty').textContent).toBe('false');
    expect(screen.getByTestId('canUndo').textContent).toBe('false');
    expect(useAppStore.getState().editors.project.records[editorKey(key)]).toBeUndefined();

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Edit dirty' })));
    rerender(<RecordHarness baseline={{ name: 'Remote v4', description: 'Remote desc' }} />);
    expect(screen.getByTestId('name').textContent).toBe('Local dirty');
    expect(screen.getByTestId('dirty').textContent).toBe('true');
  });

  it('requires a valid party on multi-party models like Inquiry at compile time and runtime', () => {
    const { update } = useAppStore.getState().editors.inquiry;

    expect(() =>
      // @ts-expect-error Inquiry requires party ('source' | 'target')
      update({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT }, { targetEmail: 'a@example.com' }),
    ).toThrow(/party is required for Inquiry/);

    expect(() =>
      update(
        // @ts-expect-error Invalid party for Inquiry
        { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, party: 'owner' },
        { targetEmail: 'a@example.com' },
      ),
    ).toThrow(/invalid party "owner" for Inquiry/);

    update(
      { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, party: 'source' },
      { targetEmail: 'a@example.com' },
      { baseline: editorEmptyDraft('inquiry', 'inviteOrganizationUser') },
    );
    expect(
      useAppStore.getState().editors.inquiry.records[
        editorKey({ ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT, party: 'source' })
      ]?.isDirty,
    ).toBe(true);

    const firstSegment = editorEmptyDraft('segment');
    const secondSegment = editorEmptyDraft('segment');
    expect(firstSegment).toEqual(secondSegment);
    expect(firstSegment.conditions).not.toBe(secondSegment.conditions);

    const transfer = editorEmptyDraft('inquiry', 'transferSpace');
    const updateSpace = editorEmptyDraft('inquiry', 'updateSpace');
    expect(transfer.type).toBe('transferSpace');
    expect(updateSpace.type).toBe('updateSpace');
    expect(transfer.content).not.toBe(updateSpace.content);
  });

  it('binds ExpirySelect directly onto SDK expiresAt values for presets, unmatched relative durations, and existing ISO timestamps', () => {
    const key = { ownerKey: ORGANIZATION_A, id: EDITOR_DRAFT } as const;

    const TokenExpiryHarness = () => {
      const editor = useEditor('token', key);
      return (
        <div>
          <span data-testid="dirty">{String(editor.isDirty)}</span>
          <ExpirySelect
            id="expiry-select"
            aria-label="Expires"
            presets={tokenExpiryPresets}
            {...editor.valueField('expiresAt', { commit: true })}
          />
        </div>
      );
    };

    render(<TokenExpiryHarness />);
    const select = screen.getByLabelText('Expires') as HTMLSelectElement;
    expect(select.value).toBe('never');
    expect(screen.getByTestId('dirty').textContent).toBe('false');

    act(() => fireEvent.change(select, { target: { value: '7' } }));
    expect(select.value).toBe('7');
    expect(screen.getByTestId('dirty').textContent).toBe('true');
    expect(
      useAppStore.getState().editors.token.records[editorKey(key)]?.versions[1]?.expiresAt,
    ).toEqual({ relativeMs: 7 * DAY_MS });

    act(() => fireEvent.change(select, { target: { value: 'never' } }));
    expect(select.value).toBe('never');
    expect(screen.getByTestId('dirty').textContent).toBe('false');

    const customDurationKey = { ownerKey: ORGANIZATION_A, id: 'custom-duration' } as const;
    const CustomDurationHarness = () => {
      const editor = useEditor('token', customDurationKey, {
        name: 'Short-lived',
        role: 'owner',
        expiresAt: { relativeMs: 12 * HOUR_MS },
      });
      return (
        <ExpirySelect
          id="custom-duration-expiry"
          aria-label="Custom duration expires"
          presets={tokenExpiryPresets}
          {...editor.valueField('expiresAt', { commit: true })}
        />
      );
    };

    render(<CustomDurationHarness />);
    const customDurationSelect = screen.getByLabelText(
      'Custom duration expires',
    ) as HTMLSelectElement;
    expect(customDurationSelect.selectedOptions[0]?.textContent).toBe('12 hours');

    const existingIsoKey = { ownerKey: ORGANIZATION_A, id: 'existing-iso' } as const;
    const ExistingExpiryHarness = () => {
      const editor = useEditor('token', existingIsoKey, {
        name: 'Prod',
        role: 'owner',
        expiresAt: '2027-01-29T00:00:00.000Z',
      });
      return (
        <ExpirySelect
          id="existing-expiry"
          aria-label="Existing expires"
          presets={tokenExpiryPresets}
          {...editor.valueField('expiresAt', { commit: true })}
        />
      );
    };

    render(<ExistingExpiryHarness />);
    const existingSelect = screen.getByLabelText('Existing expires') as HTMLSelectElement;
    expect(existingSelect.value).not.toBe('never');
    expect(existingSelect.selectedOptions[0]?.textContent).not.toBe('Never');
  });
});
