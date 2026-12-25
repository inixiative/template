import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { SourceValues } from '@inixiative/json-rules';
import {
  type Decoration,
  type FacetCondition,
  type RuleBuilderSource,
  resolve,
  validateDecoration,
} from '@inixiative/rules-builder';
import { db } from '@template/db';
import type {
  Organization,
  OrganizationUser,
  Segment,
  Space,
  Tag,
  User,
} from '@template/db/generated/client/client';
import {
  CommunicationChannel,
  CommunicationKind,
  CommunicationLogSenderModel,
  CommunicationStatus,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCommunicationLog,
  createCustomerRelationship,
  createOrganization,
  createOrganizationUser,
  createSegment,
  createSegmentMember,
  createSpace,
  createSpaceUser,
  createTag,
  createTagAttachment,
  createTagCategory,
  createUser,
} from '@template/db/test';
import { omit } from 'es-toolkit';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { acmeEmailDomainRule } from '#/modules/segment/tests/fixtures';
import { spaceRouter } from '#/modules/space';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody, post } from '#tests/utils/request';

type SegmentLens = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/space', spaceRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/me', meRouter);
  },
];

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const filled = (condition: FacetCondition, picked: string) =>
  JSON.parse(JSON.stringify(condition), (_key, node) =>
    node?.variable ? { ...omit(node, ['variable']), value: node.variable.default ?? picked } : node,
  );

describe('segment lens', () => {
  let ownerFetch: ReturnType<typeof createTestApp>['fetch'];
  let outsiderFetch: ReturnType<typeof createTestApp>['fetch'];
  let organization: Organization;
  let organizationUser: OrganizationUser;
  let owner: User;
  let space: Space;

  beforeEach(async () => {
    const { entity, context } = await createOrganizationUser({ role: 'admin' });
    organizationUser = entity;
    owner = context.user;
    organization = context.organization;
    space = (await createSpace({}, { organization })).entity;
    const { entity: spaceUser } = await createSpaceUser({ role: 'admin' }, { ...context, space });
    ownerFetch = createTestApp({
      mockUser: owner,
      mockOrganizationUsers: [organizationUser],
      mockSpaceUsers: [spaceUser],
      mount,
    }).fetch;
    outsiderFetch = createTestApp({ mockUser: (await createUser()).entity, mount }).fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const lensAt = async (path: string): Promise<SegmentLens> =>
    (await parseSuccessBody<SegmentLens>(await ownerFetch(get(`/api/v1${path}/segment/lens`))))
      .data;

  const tagOf = async (owned: Space): Promise<Tag> => {
    const { entity: tagCategory } = await createTagCategory(
      { ownerModel: 'Space' },
      { space: owned },
    );
    return (await createTag({ ownerModel: 'Space' }, { space: owned, tagCategory })).entity;
  };

  it('offers the owner’s own tags and segments by name, and nobody else’s', async () => {
    const elsewhere = (await createSpace({}, { organization })).entity;
    const mine = await tagOf(space);
    const theirs = await tagOf(elsewhere);
    const segmentOf = async (owned: Space) =>
      (
        await createSegment(
          { ownerModel: 'Space', conditions: acmeEmailDomainRule },
          { space: owned },
        )
      ).entity;
    const mySegment = await segmentOf(space);
    const theirSegment = await segmentOf(elsewhere);

    const { sourceValues } = await lensAt(`/space/${space.id}`);
    const options = sourceValues.flatMap((source) => source.options);
    expect(options).toContainEqual({ value: mine.id, label: mine.name });
    expect(options).toContainEqual({ value: mySegment.id, label: mySegment.name });
    const offered = options.map((option) => option.value);
    expect(offered).not.toContain(theirs.id);
    expect(offered).not.toContain(theirSegment.id);
  });

  it('is read by whoever may create a segment there', async () => {
    for (const path of [`/space/${space.id}`, `/organization/${organization.id}`, '/me'])
      expect((await ownerFetch(get(`/api/v1${path}/segment/lens`))).status).toBe(200);
    for (const path of [`/space/${space.id}`, `/organization/${organization.id}`])
      expect((await outsiderFetch(get(`/api/v1${path}/segment/lens`))).status).toBe(403);
  });

  it('every facet it sends is one the lens admits, and the source carries no clamp', async () => {
    await tagOf(space);
    const { source, sourceValues, decoration } = await lensAt(`/space/${space.id}`);
    expect(validateDecoration(resolve(source, { sourceValues }), decoration)).toEqual([]);
    expect(JSON.stringify(source)).not.toContain(space.id);
  });

  it('every preset saves, and finds the customers its name says', async () => {
    const customer = async (user: User) =>
      (
        await createCustomerRelationship({
          customerModel: 'User',
          providerModel: 'Space',
          customerUserId: user.id,
          providerSpaceId: space.id,
        })
      ).entity;
    const vip = (await createUser()).entity;
    const lapsed = (await createUser()).entity;
    const vipCustomer = await customer(vip);
    const lapsedCustomer = await customer(lapsed);
    const { entity: companyCustomer } = await createCustomerRelationship({
      customerModel: 'Organization',
      providerModel: 'Space',
      customerOrganizationId: (await createOrganization()).entity.id,
      providerSpaceId: space.id,
    });
    const names: Record<string, string> = {
      [vipCustomer.id]: 'vip',
      [lapsedCustomer.id]: 'lapsed',
      [companyCustomer.id]: 'company',
    };

    const tag = await tagOf(space);
    await createTagAttachment({ resourceModel: 'User' }, { user: vip, tag });
    const { entity: champions } = await createSegment(
      { ownerModel: 'Space', type: 'static', conditions: acmeEmailDomainRule },
      { space },
    );
    await createSegmentMember({}, { segment: champions, customerRelationship: vipCustomer });
    const emailed = (user: User, sentAt: Date) =>
      createCommunicationLog({
        channel: CommunicationChannel.email,
        kind: CommunicationKind.marketing,
        status: CommunicationStatus.sent,
        senderModel: CommunicationLogSenderModel.Space,
        senderOrganizationId: organization.id,
        senderSpaceId: space.id,
        recipientUserId: user.id,
        sentAt,
      });
    await emailed(vip, daysAgo(3));
    await emailed(lapsed, daysAgo(90));

    const { decoration } = await lensAt(`/space/${space.id}`);
    const found: Record<string, string[]> = {};
    for (const { label = '', condition } of decoration.facets) {
      if (!condition) continue;
      const picked = label.includes('segment') ? champions.id : tag.id;
      const response = await ownerFetch(
        post(`/api/v1/space/${space.id}/segments`, {
          name: label,
          type: 'dynamic',
          conditions: filled(condition, picked),
        }),
      );
      expect([label, response.status]).toEqual([label, 201]);
      const segment = (await parseSuccessBody<Segment>(response)).data;
      const members = await db.segmentMember.findMany({ where: { segmentId: segment.id } });
      found[label] = members
        .map(({ customerRelationshipId }) => names[customerRelationshipId])
        .sort();
    }

    expect(found).toEqual({
      'Person has tag': ['vip'],
      'Person does not have tag': ['lapsed'],
      'Person was emailed in': ['vip'],
      'Person was not emailed in': ['lapsed'],
      'Is in segment': ['vip'],
      'Is not in segment': ['company', 'lapsed'],
    });
  });
});
