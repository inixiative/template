import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { Space } from '@template/db/generated/client/client';
import { SegmentType } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createOrganizationUser,
  createSegment,
  createSpace,
} from '@template/db/test';
import { RuleDegradedError } from '@template/shared/rules';
import { attachRuleHealthToSegment } from '#/modules/segment/services/attachRuleHealthToSegments';
import { evaluateSegment } from '#/modules/segment/services/evaluateSegment';
import { expectRuleReferenceErrorDeadReferences } from '#tests/utils/deadReferences';

const acmeEmailDomainRule = {
  field: 'customerUser.email',
  operator: Operator.endsWith,
  value: '@acme.test',
};

const membersOf = (segmentId: string) => ({
  field: 'segmentMembers',
  arrayOperator: 'any',
  condition: { field: 'segment.id', operator: Operator.equals, value: segmentId },
});

describe('segment rule health — the segments a rule names, as edges', () => {
  let space: Space;

  beforeEach(async () => {
    const { context } = await createOrganizationUser({ role: 'admin' });
    space = (await createSpace({}, { organization: context.organization })).entity;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('a rule naming a segment that is gone is degraded: it evaluates nothing, and the read says why', async () => {
    const { entity: target } = await createSegment(
      { ownerModel: 'Space', type: SegmentType.dynamic, conditions: acmeEmailDomainRule },
      { space },
    );
    const { entity: dependent } = await createSegment(
      { ownerModel: 'Space', type: SegmentType.dynamic, conditions: membersOf(target.id) },
      { space },
    );

    await db.segment.update({ where: { id: target.id }, data: { deletedAt: new Date() } });

    const { ruleIssues } = await attachRuleHealthToSegment(dependent);
    expect(ruleIssues).toEqual([
      {
        kind: 'reference',
        reference: { model: 'Segment', id: target.id },
        detail: `rule names a Segment that no longer resolves: ${target.id}`,
      },
    ]);
    await expect(evaluateSegment(dependent)).rejects.toBeInstanceOf(RuleDegradedError);

    await db.withDeleted(() =>
      db.segment.update({ where: { id: target.id }, data: { deletedAt: null } }),
    );
    expect((await attachRuleHealthToSegment(dependent)).ruleIssues).toEqual([]);
    expect(await evaluateSegment(dependent)).toEqual([]);
  });

  it('degradation propagates up the graph: naming a degraded segment degrades the namer, and clears with it', async () => {
    const { entity: target } = await createSegment(
      { ownerModel: 'Space', type: SegmentType.dynamic, conditions: acmeEmailDomainRule },
      { space },
    );
    const { entity: middle } = await createSegment(
      { ownerModel: 'Space', type: SegmentType.dynamic, conditions: membersOf(target.id) },
      { space },
    );
    const { entity: top } = await createSegment(
      { ownerModel: 'Space', type: SegmentType.dynamic, conditions: membersOf(middle.id) },
      { space },
    );

    await db.segment.update({ where: { id: target.id }, data: { deletedAt: new Date() } });

    expect((await attachRuleHealthToSegment(top)).ruleIssues).toEqual([
      {
        kind: 'reference',
        reference: { model: 'Segment', id: middle.id },
        detail: `rule names a Segment whose own rule is degraded: ${middle.id}`,
      },
    ]);
    await expect(evaluateSegment(top)).rejects.toBeInstanceOf(RuleDegradedError);

    await db.withDeleted(() =>
      db.segment.update({ where: { id: target.id }, data: { deletedAt: null } }),
    );
    expect((await attachRuleHealthToSegment(top)).ruleIssues).toEqual([]);
    expect(await evaluateSegment(top)).toEqual([]);
  });

  it('a membership loop is refused at save', async () => {
    const { entity: a } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailDomainRule },
      { space },
    );
    const { entity: b } = await createSegment(
      { ownerModel: 'Space', conditions: membersOf(a.id) },
      { space },
    );

    await expect(
      db.segment.update({ where: { id: a.id }, data: { conditions: membersOf(b.id) } }),
    ).rejects.toThrow('form a loop');
  });

  it('a save resending the stored rule passes while it names a dead reference; a changed rule naming it is refused', async () => {
    const { entity: target } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailDomainRule },
      { space },
    );
    const { entity: dependent } = await createSegment(
      { ownerModel: 'Space', conditions: membersOf(target.id) },
      { space },
    );
    await db.segment.update({ where: { id: target.id }, data: { deletedAt: new Date() } });

    const renamed = await db.segment.update({
      where: { id: dependent.id },
      data: { name: 'renamed', conditions: membersOf(target.id) },
    });
    expect(renamed.name).toBe('renamed');

    expect(
      await expectRuleReferenceErrorDeadReferences(
        db.segment.update({
          where: { id: dependent.id },
          data: { conditions: { all: [membersOf(target.id), acmeEmailDomainRule] } },
        }),
      ),
    ).toEqual([{ model: 'Segment', id: target.id, state: 'deleted' }]);
  });
});
