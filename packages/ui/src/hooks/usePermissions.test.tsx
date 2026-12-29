/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:ui, primitive:authz
 */
import { describe, expect, it } from 'bun:test';
import type { AccessorName } from '@template/db';
import { usePermissions } from '@template/ui/hooks/usePermissions';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import type { OwnedRecordKeys } from '@template/ui/lib/tenantOwner';
import { buildActorInSpace } from '@template/ui/test/buildActorInSpace';
import { withPage } from '@template/ui/test/withPage';

type ProbeResult = ReturnType<typeof usePermissions>;

const Probe = ({
  model,
  record,
  ownership,
  onResult,
}: {
  model: AccessorName;
  record?: OwnedRecordKeys | null;
  ownership?: MyMembershipOwnership;
  onResult: (result: ProbeResult) => void;
}) => {
  onResult(usePermissions(model, record, ownership));
  return null;
};

describe('usePermissions', () => {
  it('allows org owners to create and manage owned records, while blocking manage on inherited rows', async () => {
    const actor = await buildActorInSpace({ organization: 'owner' });
    const ownedRow: OwnedRecordKeys = {
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
    };
    const inheritedRow: OwnedRecordKeys = { ownerModel: 'default' };

    let result!: ProbeResult;
    await withPage(
      <Probe
        model="emailTemplate"
        record={ownedRow}
        onResult={(value) => {
          result = value;
        }}
      />,
      { actor, path: `/settings?org=${actor.organizationId}`, routes: {} },
      async () => {
        expect(result.owner).toEqual({
          ownerModel: 'Organization',
          userId: null,
          organizationId: actor.organizationId,
          spaceId: null,
        });
        expect(result.canCreate).toBe(true);
        expect(result.isOwned).toBe(true);
        expect(result.canManage).toBe(true);
        expect(result.isOwnedRecord(inheritedRow)).toBe(false);
        expect(result.canManageRecord(inheritedRow)).toBe(false);
      },
    );
  });

  it('denies create and manage for read-only org members even on org-owned rows', async () => {
    const actor = await buildActorInSpace({ organization: 'member' });
    const ownedRow: OwnedRecordKeys = {
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
    };

    let result!: ProbeResult;
    await withPage(
      <Probe
        model="emailTemplate"
        record={ownedRow}
        onResult={(value) => {
          result = value;
        }}
      />,
      { actor, path: `/settings?org=${actor.organizationId}`, routes: {} },
      async () => {
        expect(result.isOwned).toBe(true);
        expect(result.canCreate).toBe(false);
        expect(result.canManage).toBe(false);
      },
    );
  });

  it('scopes space owners separately from inherited org rows and supports ownedByMyMembership', async () => {
    const actor = await buildActorInSpace({ organization: 'member', space: 'owner' });
    const orgRow: OwnedRecordKeys = {
      ownerModel: 'Organization',
      organizationId: actor.organizationId,
    };
    const spaceRow: OwnedRecordKeys = {
      ownerModel: 'Space',
      organizationId: actor.organizationId,
      spaceId: actor.spaceId,
    };
    const spaceUserRow: OwnedRecordKeys = {
      ownerModel: 'SpaceUser',
      organizationId: actor.organizationId,
      spaceId: actor.spaceId,
      userId: actor.me.id,
    };

    let spaceResult!: ProbeResult;
    await withPage(
      <Probe
        model="emailTemplate"
        record={orgRow}
        onResult={(value) => {
          spaceResult = value;
        }}
      />,
      { actor, path: `/settings?org=${actor.organizationId}&space=${actor.spaceId}`, routes: {} },
      async () => {
        expect(spaceResult.canCreate).toBe(true);
        expect(spaceResult.isOwned).toBe(false);
        expect(spaceResult.canManage).toBe(false);
        expect(spaceResult.canManageRecord(spaceRow)).toBe(true);
      },
    );

    let memberResult!: ProbeResult;
    await withPage(
      <Probe
        model="integration"
        record={spaceUserRow}
        ownership={{ ownedByMyMembership: true }}
        onResult={(value) => {
          memberResult = value;
        }}
      />,
      { actor, path: `/settings?org=${actor.organizationId}&space=${actor.spaceId}`, routes: {} },
      async () => {
        expect(memberResult.owner).toEqual({
          ownerModel: 'SpaceUser',
          userId: actor.me.id,
          organizationId: actor.organizationId,
          spaceId: actor.spaceId,
        });
        expect(memberResult.isOwned).toBe(true);
        expect(memberResult.scopeKey).not.toBe(spaceResult.scopeKey);
      },
    );
  });
});
