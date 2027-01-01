import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { LensFieldMap } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createEmailTemplate,
  createOrganization,
  createOrganizationUser,
  createSegment,
  createSpace,
  createSpaceUser,
  createTag,
  createTagCategory,
  createUser,
} from '@template/db/test';
import { PREFLIGHT_CODE_SPECS } from '@template/email/preflight';
import { emailTemplateRegistry } from '@template/email/registry/emailTemplateRegistry';
import { adminEmailTemplateRouter, emailTemplateRouter } from '#/modules/emailTemplate';
import { createTestApp } from '#tests/createTestApp';
import { get, parseSuccessBody } from '#tests/utils/request';

type LensPayload = {
  source: {
    model: string;
    mapName: string;
    maps: Record<string, LensFieldMap>;
  };
  decoration: {
    facets: { path?: string; label?: string }[];
    labels: { paths: Record<string, { label: string }> };
  };
  sourceValues: { model: string; field: string; options: { value: unknown; label?: string }[] }[];
};

const optionsOf = (lens: LensPayload, model: string): unknown[] =>
  lens.sourceValues
    .filter((source) => source.model === model)
    .flatMap((source) => source.options.map((o) => o.value));

const fieldsOf = (lens: LensPayload, model: string): string[] =>
  Object.keys(lens.source.maps[lens.source.mapName]?.models[model]?.fields ?? {}).sort();

describe('GET /api/v1/emailTemplate/info', () => {
  it('serves static grammar, registry slugs, defaults, and preflight codes without authentication', async () => {
    const { fetch } = createTestApp({
      mount: [(app) => app.route('/api/v1/emailTemplate', emailTemplateRouter)],
    });
    const response = await fetch(get('/api/v1/emailTemplate/info'));
    expect(response.status).toBe(200);
    const { data } = await parseSuccessBody<{
      guide: Record<string, string>;
      types: {
        kinds: string[];
        ownerModels: string[];
        slugs: string[];
        scopeRoots: string[];
        systemTokens: { name: string; kind: string; railProvided: boolean }[];
        recipientFields: { path: string }[];
        markup: {
          elseIf: string;
          datetime: string;
          value: string;
          categorize: string;
          eachMaxElements: number;
          eachMaxDepth: number;
        };
        preflight: { codes: { code: string; defaultSeverity: string }[] };
      };
    }>(response);
    expect(Object.keys(data.guide).length).toBeGreaterThan(0);
    expect(data.types.kinds).toContain('system');
    expect(data.types.ownerModels).toContain('default');
    expect(data.types.slugs).toEqual(Object.keys(emailTemplateRegistry));
    expect(data.types.scopeRoots).toEqual(['sender', 'recipient', 'data', 'system']);
    expect(data.types.systemTokens).toContainEqual({
      name: 'platformName',
      kind: 'String',
      railProvided: false,
    });
    expect(data.types.systemTokens).toContainEqual({
      name: 'unsubscribeUrl',
      kind: 'String',
      railProvided: true,
    });
    expect(data.types.recipientFields.map((field) => field.path)).toContain('email');
    expect(data.types.markup.elseIf).toContain('else if');
    expect(data.types.markup.datetime).toContain('datetime');
    expect(data.types.markup.value).toContain('value');
    expect(data.types.markup.categorize).toContain('categorize');
    expect(data.types.markup.eachMaxElements).toBe(100);
    expect(data.types.markup.eachMaxDepth).toBe(2);
    expect(data.types.preflight.codes.map((entry) => entry.code)).toEqual(
      PREFLIGHT_CODE_SPECS.map((entry) => entry.code),
    );
  });
});

describe('GET /api/admin/emailTemplate/readLens', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let superadmin: User;

  beforeEach(async () => {
    superadmin = (await createUser({ platformRole: PlatformRole.superadmin })).entity;
    const harness = createTestApp({
      mockUser: superadmin,
      mount: [(app) => app.route('/api/admin/emailTemplate', adminEmailTemplateRouter)],
    });
    fetch = harness.fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('serves the registry projection narrowed by the default-tier row lens', async () => {
    await createEmailTemplate({
      slug: 'welcome',
      ownerModel: 'default',
      locale: 'en',
      lens: {
        recipient: { picks: ['email'], relations: { organizationUsers: { picks: ['role'] } } },
        data: { picks: ['name'] },
      },
    });

    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(get('/api/admin/emailTemplate/readLens?slug=welcome')),
    );

    expect(data.source.model).toBe('Email');
    expect(fieldsOf(data, 'Email')).toEqual(['data', 'recipient', 'system']);
    expect(fieldsOf(data, 'User')).toEqual(['email', 'name', 'organizationUsers']);
    expect(fieldsOf(data, 'OrganizationUser')).toEqual(['role']);
    expect(data.decoration.facets.map((f) => f.path)).toEqual(['recipient', 'data', 'system']);
  });

  it('the row narrows the data lens the registry entry declares', async () => {
    await createEmailTemplate({
      slug: 'inquiry-invite-organization-user',
      ownerModel: 'default',
      locale: 'en',
      lens: {
        sender: { picks: ['name'] },
        data: { picks: ['content'], relations: { sourceOrganization: { picks: ['name'] } } },
      },
    });

    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(get('/api/admin/emailTemplate/readLens?slug=inquiry-invite-organization-user')),
    );

    expect(data.source.maps[data.source.mapName]?.models.Email?.fields.data).toMatchObject({
      kind: 'object',
      type: 'Inquiry',
    });
    expect(fieldsOf(data, 'Inquiry')).toEqual(['content', 'sourceOrganization']);
    expect(fieldsOf(data, 'Organization')).toEqual(['id', 'name']);
  });

  it('falls back to the engine default lens when no default-tier row declares one', async () => {
    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(get('/api/admin/emailTemplate/readLens?slug=inquiry-invite-organization-user')),
    );

    expect(fieldsOf(data, 'Email')).toEqual(['data', 'recipient', 'sender', 'system']);
    expect(fieldsOf(data, 'User')).toEqual([
      'customerRelationshipsAsCustomer',
      'email',
      'id',
      'name',
      'organizationUsers',
      'spaceUsers',
      'tagAttachments',
    ]);
    expect(fieldsOf(data, 'Inquiry')).toContain('content');
    expect(fieldsOf(data, 'Organization')).toContain('name');
  });

  it('serves a recipient plus an unknown data bag for a slug the registry does not know', async () => {
    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(get('/api/admin/emailTemplate/readLens?slug=adhoc')),
    );

    expect(fieldsOf(data, 'Email')).toEqual(['data', 'recipient', 'system']);
    expect(data.source.maps[data.source.mapName]?.models.Email?.fields.data).toEqual({
      kind: 'scalar',
      type: 'Json',
    });
    expect(data.decoration.facets.map(({ label, path }) => label ?? path)).toEqual([
      'Recipient has tag',
      'Recipient is in segment',
      'recipient',
      'data',
      'system',
    ]);
    expect(data.decoration.labels.paths).toEqual({
      recipient: { label: 'Recipient' },
      data: { label: 'Data' },
      system: { label: 'System' },
    });
  });

  it('rejects mismatched polymorphic owner keys with 422', async () => {
    const response = await fetch(
      get('/api/admin/emailTemplate/readLens?slug=adhoc&ownerModel=Organization'),
    );
    expect(response.status).toBe(422);
  });
});

describe('GET /api/admin/emailTemplate/readLens — the picker offers what the owner can see', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];

  beforeEach(async () => {
    const superadmin = (await createUser({ platformRole: PlatformRole.superadmin })).entity;
    const harness = createTestApp({
      mockUser: superadmin,
      mount: [(app) => app.route('/api/admin/emailTemplate', adminEmailTemplateRouter)],
    });
    fetch = harness.fetch;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it("platform tags plus the owner's tags and segments, never another owner's", async () => {
    const { entity: mine } = await createOrganization();
    const { entity: theirs } = await createOrganization();
    const platformTag = (await createTag()).entity;
    const myTag = (
      await createTag(
        { ownerModel: 'Organization' },
        {
          organization: mine,
          tagCategory: (
            await createTagCategory({ ownerModel: 'Organization' }, { organization: mine })
          ).entity,
        },
      )
    ).entity;
    const theirTag = (
      await createTag(
        { ownerModel: 'Organization' },
        {
          organization: theirs,
          tagCategory: (
            await createTagCategory({ ownerModel: 'Organization' }, { organization: theirs })
          ).entity,
        },
      )
    ).entity;
    const mySegment = (await createSegment({ ownerModel: 'Organization' }, { organization: mine }))
      .entity;
    const theirSegment = (
      await createSegment({ ownerModel: 'Organization' }, { organization: theirs })
    ).entity;

    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(
        get(
          `/api/admin/emailTemplate/readLens?slug=picker-probe&ownerModel=Organization&organizationId=${mine.id}`,
        ),
      ),
    );

    const tags = optionsOf(data, 'Tag');
    expect(tags).toContain(platformTag.id);
    expect(tags).toContain(myTag.id);
    expect(tags).not.toContain(theirTag.id);
    const segments = optionsOf(data, 'Segment');
    expect(segments).toContain(mySegment.id);
    expect(segments).not.toContain(theirSegment.id);
    expect(optionsOf(data, 'Organization')).toEqual([mine.id]);
    expect(optionsOf(data, 'Space')).toEqual([]);
  });

  it("a space template offers its own space by default, never its siblings or another organization's", async () => {
    const { entity: mine } = await createOrganization();
    const { entity: theirs } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: mine });
    const { entity: sibling } = await createSpace({}, { organization: mine });
    await createSpace({}, { organization: theirs });
    const { entity: member } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      {},
      { user: member, organization: mine },
    );
    await createSpaceUser({}, { user: member, organization: mine, space, organizationUser });

    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(
        get(
          `/api/admin/emailTemplate/readLens?slug=picker-probe&ownerModel=Space&organizationId=${mine.id}&spaceId=${space.id}`,
        ),
      ),
    );

    expect(optionsOf(data, 'Organization')).toEqual([]);
    expect(optionsOf(data, 'Space')).toEqual([space.id]);
    expect(optionsOf(data, 'Space')).not.toContain(sibling.id);
  });

  it('a platform template offers platform tags and no segments', async () => {
    const { entity: org } = await createOrganization();
    const platformTag = (await createTag()).entity;
    const orgTag = (
      await createTag(
        { ownerModel: 'Organization' },
        {
          organization: org,
          tagCategory: (
            await createTagCategory({ ownerModel: 'Organization' }, { organization: org })
          ).entity,
        },
      )
    ).entity;
    await createSegment({ ownerModel: 'Organization' }, { organization: org });

    const { data } = await parseSuccessBody<LensPayload>(
      await fetch(get('/api/admin/emailTemplate/readLens?slug=picker-probe')),
    );

    const tags = optionsOf(data, 'Tag');
    expect(tags).toContain(platformTag.id);
    expect(tags).not.toContain(orgTag.id);
    expect(optionsOf(data, 'Segment')).toEqual([]);
    expect(optionsOf(data, 'Organization')).toContain(org.id);
  });
});
