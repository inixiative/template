import { describe, expect, it } from 'bun:test';
import { listBindings, projectLens, toLensSelect } from '@inixiative/json-rules';
import { emailLensFor } from '@template/email/registry/emailLensFor';
import {
  emailTemplateRegistry,
  narrowSlotLensToRowsMatchingOrThrow,
} from '@template/email/registry/emailTemplateRegistry';
import { emailLens } from '@template/email/rules';

describe('narrowSlotLensToRowsMatchingOrThrow', () => {
  it("targets the template's recipient lens with a bound where — the shape is the lens's, not the entry's", () => {
    const where = { field: 'id', operator: 'equals', value: 'u1' } as const;
    const lens = narrowSlotLensToRowsMatchingOrThrow(emailLens().recipient, where);
    const paths = Object.keys(projectLens(lens));
    expect(paths).toContain('User.tagAttachments.tag');
    expect(paths).toContain('User.customerRelationshipsAsCustomer.segmentMembers.segment');
    expect(projectLens(lens).User?.whereClauses).toEqual([where]);
  });

  it('targets a recipient lens that keeps no id: the targeting where sits in its first layer', () => {
    const where = { field: 'id', operator: 'equals', value: 'u1' } as const;
    const lens = narrowSlotLensToRowsMatchingOrThrow(
      emailLens({ narrowing: { recipient: { picks: ['email'] } } }).recipient,
      where,
    );
    expect(() => toLensSelect(lens)).not.toThrow();
    expect(projectLens(lens).User?.whereClauses).toEqual([where]);
  });

  it('refuses a recipient lens that hides the email delivery addresses', () => {
    expect(() =>
      emailLensFor('welcome', { ownerModel: 'default' }, { recipient: { picks: ['id', 'name'] } }),
    ).toThrow(/must keep `email`/);
  });
});

describe('registry — declarative invariants', () => {
  const entityPicks = (entry: (typeof emailTemplateRegistry)[string]) =>
    (entry.entity.root as { picks: string[] }).picks;

  it('every recipient bind names a field the entity picks', () => {
    for (const entry of Object.values(emailTemplateRegistry)) {
      for (const name of listBindings(entry.recipients.where, { required: true }))
        expect(entityPicks(entry)).toContain(name);
    }
  });

  it('every sender id names a field the entity picks', () => {
    for (const entry of Object.values(emailTemplateRegistry)) {
      for (const [key, field] of Object.entries(entry.sender)) {
        if (key !== 'type') expect(entityPicks(entry)).toContain(field);
      }
    }
  });

  it('entries are plain serializable data (no functions)', () => {
    for (const entry of Object.values(emailTemplateRegistry)) {
      expect(JSON.parse(JSON.stringify(entry))).toEqual(entry);
    }
  });
});
