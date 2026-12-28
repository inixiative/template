import { describe, expect, it } from 'bun:test';
import { checkTransition } from '@inixiative/transitions';
import type { HydratedRecord } from '@template/db';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { createPermissions } from '@template/permissions/client';
import { check } from '@template/permissions/rebac';
import { transitions } from '@template/permissions/transitions';

describe('fileVersionTransitions', () => {
  const baseRow = {
    id: '01900000-0000-7000-8000-000000000099',
    artifactId: '01900000-0000-7000-8000-000000000098',
    deletedAt: null as Date | null,
    status: FileVersionStatus.pending,
  };

  it('permits system-only legality checks for expire, purge, and finishPurge without an authorizer', () => {
    expect(
      checkTransition(transitions, 'db:FileVersion', 'expire', baseRow, {
        status: FileVersionStatus.failed,
      }),
    ).toBe(true);
    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'expire',
        { ...baseRow, deletedAt: new Date() },
        { status: FileVersionStatus.failed },
      ),
    ).toBe(true);

    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'purge',
        { ...baseRow, status: FileVersionStatus.active, deletedAt: new Date() },
        { status: FileVersionStatus.purging },
      ),
    ).toBe(true);

    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'finishPurge',
        { ...baseRow, status: FileVersionStatus.purging, deletedAt: new Date() },
        { status: FileVersionStatus.purged },
      ),
    ).toBe(true);
    // finishPurge still succeeds if the parent artifact was revived after purging began
    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'finishPurge',
        { ...baseRow, status: FileVersionStatus.purging, deletedAt: null },
        { status: FileVersionStatus.purged },
      ),
    ).toBe(true);
  });

  it('rejects illegal state transitions even in legality-only mode', () => {
    // Cannot purge a live (not-deleted) active version
    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'purge',
        { ...baseRow, status: FileVersionStatus.active, deletedAt: null },
        { status: FileVersionStatus.purging },
      ),
    ).not.toBe(true);
    // Cannot expire an active version
    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'expire',
        { ...baseRow, status: FileVersionStatus.active },
        { status: FileVersionStatus.failed },
      ),
    ).not.toBe(true);
    // Cannot finishPurge directly from active
    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'finishPurge',
        { ...baseRow, status: FileVersionStatus.active, deletedAt: new Date() },
        { status: FileVersionStatus.purged },
      ),
    ).not.toBe(true);
  });

  it('denies every regular actor on permission: null system transitions', () => {
    const permix = createPermissions();
    const authorize = (rule: Parameters<typeof check>[3], row: Record<string, unknown>) =>
      check(permix, 'fileVersion', row as HydratedRecord, rule);

    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'expire',
        baseRow,
        { status: FileVersionStatus.failed },
        { authorize },
      ),
    ).not.toBe(true);

    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'purge',
        { ...baseRow, status: FileVersionStatus.active, deletedAt: new Date() },
        { status: FileVersionStatus.purging },
        { authorize },
      ),
    ).not.toBe(true);

    expect(
      checkTransition(
        transitions,
        'db:FileVersion',
        'finishPurge',
        { ...baseRow, status: FileVersionStatus.purging, deletedAt: new Date() },
        { status: FileVersionStatus.purged },
        { authorize },
      ),
    ).not.toBe(true);
  });
});
