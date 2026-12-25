import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { cacheKey, db, redisClient } from '@template/db';
import { cleanupTouchedTables, createOrganization, createSpace } from '@template/db/test';
import { type EntitlementEntry, toEntitlementEntry } from '@template/permissions';
import { createPermissions } from '@template/permissions/client';
import * as telemetry from '@template/shared/telemetry';
import { validateEntitlementGrants } from '#/lib/permissions/validateEntitlementGrants';
import { entitlementInputFor } from '#tests/utils/entitlementInputFor';

describe('validating a batch of entitlement grants', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const createOrganizationOwner = async () => {
    const { entity: organization } = await createOrganization();
    const writer = createPermissions();
    await writer.setup({
      resource: 'db:Organization',
      id: organization.id,
      actions: { own: true },
    });
    return { organization, writer };
  };

  const spaceGrant = (id: string): EntitlementEntry =>
    toEntitlementEntry(entitlementInputFor('db:Integration', ['db:Space', id, 'space'], ['read']));

  it('reads the spaces together and hydrates their shared organization once on a warm cache', async () => {
    const { organization, writer } = await createOrganizationOwner();
    const { entity: first } = await createSpace({}, { organization });
    const { entity: second } = await createSpace({}, { organization });
    const grants = [spaceGrant(first.id), spaceGrant(second.id), spaceGrant(first.id)];
    await db.txn(() => validateEntitlementGrants(writer, grants));
    const spans = spyOn(telemetry, 'withSpan');
    const reads = spyOn(redisClient(), 'get');
    try {
      await db.txn(() => validateEntitlementGrants(writer, grants));
      expect(
        spans.mock.calls.map(([name]) => name).filter((name) => name.startsWith('Space.')),
      ).toEqual(['Space.findMany']);
      expect(
        reads.mock.calls.filter(([key]) => key === cacheKey('organization', organization.id)),
      ).toHaveLength(1);
    } finally {
      reads.mockRestore();
      spans.mockRestore();
    }
  });

  it('uses the right space for each grant even when the same space appears twice', async () => {
    const { organization, writer } = await createOrganizationOwner();
    const { entity: held } = await createSpace({}, { organization });
    const { entity: other } = await createSpace();
    await expect(
      validateEntitlementGrants(writer, [
        spaceGrant(held.id),
        spaceGrant(other.id),
        spaceGrant(held.id),
      ]),
    ).rejects.toMatchObject({ status: 403, message: expect.stringContaining(other.id) });
  });

  it('checks each grant from the same anchor and reports the first denial before a later bad anchor', async () => {
    const { organization, writer } = await createOrganizationOwner();
    const grant = (action: string) =>
      toEntitlementEntry(
        entitlementInputFor(
          'db:Integration',
          ['db:Organization', organization.id, 'organization'],
          [action],
        ),
      );
    const read = grant('read');
    const unknown = { ...read, anchor: { ...read.anchor, resource: 'db:Unknown' } };
    await expect(
      validateEntitlementGrants(writer, [read, grant('manage'), unknown]),
    ).rejects.toMatchObject({ status: 403 });
  });
});
