import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { Condition } from '@inixiative/json-rules';
import {
  builderSource,
  describeFieldPath,
  type Facet,
  getNode,
  presetSeed,
  resolve,
  setNode,
  validateDecoration,
  variableSlots,
  viewRoot,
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
  cleanupTouchedTables,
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
import { lensFields } from '@template/shared/rules';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { segmentRuleDecoration } from '#/modules/segment/lib/segmentRuleDecoration';
import { segmentRuleLens } from '#/modules/segment/lib/segmentRuleLens';
import type { SegmentLensSurface } from '#/modules/segment/services/fetchSegmentLens';
import {
  acmeEmailDomainRule,
  createEmailFromSpace,
  segmentMemberCustomerRelationshipIds,
} from '#/modules/segment/tests/fixtures';
import { spaceRouter } from '#/modules/space';
import { createTestApp, type MountFn } from '#tests/createTestApp';
import { get, parseSuccessBody, post } from '#tests/utils/request';

const mount: MountFn[] = [
  (app) => {
    app.route('/api/v1/space', spaceRouter);
    app.route('/api/v1/organization', organizationRouter);
    app.route('/api/v1/me', meRouter);
  },
];

const pickedInto = (preset: Facet, value: string): Condition =>
  variableSlots(preset.condition ?? true)
    .filter(({ variable }) => variable.default === undefined)
    .reduce<Condition>(
      (rule, { path }) =>
        setNode(rule, path, { ...(getNode(rule, path) as object), value } as Condition),
      presetSeed(preset),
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

  const lensAt = async (path: string): Promise<SegmentLensSurface> =>
    (
      await parseSuccessBody<SegmentLensSurface>(
        await ownerFetch(get(`/api/v1${path}/segment/readLens`)),
      )
    ).data;

  const tagOf = async (owned: Space): Promise<Tag> => {
    const { entity: tagCategory } = await createTagCategory(
      { ownerModel: 'Space' },
      { space: owned },
    );
    return (await createTag({ ownerModel: 'Space' }, { space: owned, tagCategory })).entity;
  };

  const save = async (name: string, conditions: Condition): Promise<Segment> => {
    const response = await ownerFetch(
      post(`/api/v1/space/${space.id}/segments`, { name, type: 'dynamic', conditions }),
    );
    expect([name, response.status]).toEqual([name, 201]);
    return (await parseSuccessBody<Segment>(response)).data;
  };

  it('offers the owner’s own tags and segments by name, and not another space’s', async () => {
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
      expect((await ownerFetch(get(`/api/v1${path}/segment/readLens`))).status).toBe(200);
    for (const path of [`/space/${space.id}`, `/organization/${organization.id}`])
      expect((await outsiderFetch(get(`/api/v1${path}/segment/readLens`))).status).toBe(403);
  });

  it('every facet it sends is one the lens admits, and the source carries no clamp', async () => {
    await tagOf(space);
    const { source, sourceValues, decoration } = await lensAt(`/space/${space.id}`);
    expect(validateDecoration(resolve(source, { sourceValues }), decoration)).toEqual([]);
    expect(JSON.stringify(source)).not.toContain(space.id);
  });

  it('every step to a field it shows, but an id, has a name written for people', () => {
    const root = viewRoot(resolve(builderSource(segmentRuleLens)));
    const unnamed = lensFields(segmentRuleLens)
      .map(({ path }) => path)
      .filter((path) => path.split('.').at(-1) !== 'id')
      .filter(
        (path) =>
          !describeFieldPath(root, path, segmentRuleDecoration.labels)?.spans.every(
            ({ label }) => label,
          ),
      );
    expect(unnamed).toEqual([]);
    expect(
      describeFieldPath(root, 'customerUser.email', segmentRuleDecoration.labels)?.labels,
    ).toEqual(['Person', 'Email']);
    expect(segmentRuleDecoration.labels?.models?.CustomerRelationship).toEqual({
      label: 'Customer',
    });
  });

  it('offers no customer’s id, which a segment rule may not read', async () => {
    const { source } = await lensAt(`/space/${space.id}`);
    const { picks, relations } = source.narrowing.root;
    expect(picks).not.toContain('id');
    for (const customer of ['customerUser', 'customerOrganization', 'customerSpace'])
      expect(relations?.[customer]?.picks).not.toContain('id');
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
    await createEmailFromSpace(space, vip, 3);
    await createEmailFromSpace(space, lapsed, 90);

    const { decoration } = await lensAt(`/space/${space.id}`);
    const found: Record<string, string[]> = {};
    for (const facet of decoration.facets) {
      if (!facet.condition) continue;
      const { label = '' } = facet;
      const picked = label.includes('segment') ? champions.id : tag.id;
      const segment = await save(label, pickedInto(facet, picked));
      const ids = await segmentMemberCustomerRelationshipIds(segment.id);
      found[label] = ids.map((id) => names[id]).sort();
    }

    expect(found).toEqual({
      'Person has tag': ['vip'],
      'Person does not have tag': ['lapsed'],
      'Person was emailed in': ['vip'],
      'Person was not emailed in': ['lapsed'],
      'Customer is in segment': ['vip'],
      'Customer is not in segment': ['company', 'lapsed'],
    });
  });

  it('the rule the picker starts a list on saves, whether it holds values or related rows', async () => {
    for (const field of ['acceptedKinds', 'segmentMembers'])
      await save(field, { field, arrayOperator: 'notEmpty' });
  });
});
