import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { z } from '@hono/zod-openapi';
import { db, type HydratedRecord, hydrate, resourceOfModel } from '@template/db';
import type { Organization, Role, Space, User } from '@template/db/generated/client/client';
import { AuthProviderType, FlowKey, WebhookModel } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createContact,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { toEntitlementInput } from '@template/permissions';
import { createPermissions } from '@template/permissions/client';
import { check, pseudoRecordsBelowAnchor, schemaMap } from '@template/permissions/rebac';
import { app } from '#/app';
import { resolveRouteArgs } from '#/lib/routeTemplates/utils/resolveRouteArgs';
import { AUTH_PROBE_HEADER, AUTH_PROBE_SECRET } from '#/lib/utils/authProbe';
import { validateSubmodelPermission } from '#/middleware/validations/validateSubmodelPermission';
import { Modules } from '#/modules/modules';
import { createKeyedToken } from '#tests/utils/createKeyedToken';
import { createUserJwt } from '#tests/utils/createUserJwt';

afterEach(async () => {
  await cleanupTouchedTables(db);
});

type Headers = Record<string, string>;

const jwt = async (user: User): Promise<Headers> => ({
  authorization: (await createUserJwt(user)).authorization,
});

const bearer = (rawKey: string): Headers => ({ authorization: `Bearer ${rawKey}` });

const userToken = async (user: User, role: Role): Promise<Headers> =>
  bearer((await createKeyedToken({ ownerModel: 'User', role }, { user })).rawKey);

const validPostBody = (path: string): Record<string, unknown> => {
  const seq = nextFactorySequenceNumber();
  if (path.endsWith('/contacts'))
    return { type: 'linkedin', value: { url: `https://linkedin.com/in/user-${seq}` } };
  if (path.endsWith('/integrations')) return { name: `Integration ${seq}` };
  if (path.endsWith('/webhookSubscriptions'))
    return { resourceModel: WebhookModel.CustomerRelationship, url: `https://example.com/${seq}` };
  if (path.endsWith('/segments/estimateReach'))
    return { conditions: { field: 'status', operator: 'equals', value: 'active' } };
  if (path.endsWith('/segments'))
    return {
      name: `Segment ${seq}`,
      conditions: { field: 'status', operator: 'equals', value: 'active' },
    };
  if (path.endsWith('/authProviders'))
    return {
      type: AuthProviderType.OAUTH,
      provider: `google-${seq}`,
      name: `Google ${seq}`,
      config: {},
      secrets: {},
    };
  if (path.endsWith('/flows')) return { flowKey: Object.values(FlowKey)[0], bindings: {} };
  throw new Error(`No valid POST body fixture configured for ${path}`);
};

const gate = async (
  headers: Headers,
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
) => {
  const response = await app.request(`/api/v1${path}`, {
    method,
    headers: { ...headers, 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body ?? validPostBody(path)) : undefined,
  });
  if (response.status === 403) return 'denied';
  if (response.status === 401) return 'unauthenticated';
  if (response.ok || response.status === 400 || response.status === 409 || response.status === 422)
    return 'passes';
  return `unexpected ${response.status}`;
};

describe('submodel actions act on the submodel, under the owner (R38)', () => {
  let organization: Organization;
  let space: Space;
  const org: Record<string, Headers> = {};
  const spc: Record<string, Headers> = {};
  const noSeat: Record<string, Headers> = {};
  let outsider: Headers;
  let spaceOutsider: Headers;

  const anOutsider = async () =>
    jwt((await createOrganizationUser({ role: 'owner' })).context.user);

  const orgRoles = ['owner', 'admin', 'member', 'viewer'] as const;

  beforeEach(async () => {
    ({ entity: organization } = await createOrganization());
    ({ entity: space } = await createSpace({}, { organization }));
    for (const role of orgRoles) {
      const { context } = await createOrganizationUser({ role }, { organization });
      org[role] = await jwt(context.user);
    }
    for (const role of ['owner', 'admin'] as const) {
      const { context } = await createOrganizationUser({ role }, { organization });
      noSeat[role] = await jwt(context.user);
    }
    for (const role of orgRoles) {
      const { context } = await createOrganizationUser({ role: 'member' }, { organization });
      await createSpaceUser({ role }, { ...context, space });
      spc[role] = await jwt(context.user);
    }
    outsider = await anOutsider();
    spaceOutsider = await anOutsider();
  });

  const statuses = async (callers: Record<string, Headers>, method: 'GET' | 'POST', path: string) =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(callers).map(async ([who, headers]) => [
          who,
          await gate(headers, method, path),
        ]),
      ),
    );

  const outcomes = (
    callers: string[],
    passing: string[],
    fixed: Record<string, string> = {},
  ): Record<string, string> =>
    Object.fromEntries(
      callers.map((who) => [who, fixed[who] ?? (passing.includes(who) ? 'passes' : 'denied')]),
    );

  type Row = { name: string; path: string; create?: string[]; list?: string[] };

  const members = ['owner', 'admin', 'member', 'viewer'];
  const managers = ['owner', 'admin'];
  const operators = ['owner', 'admin', 'member'];

  const expectRow = async (
    callers: Record<string, Headers>,
    at: (path: string) => string,
    row: Row,
  ) => {
    const names = Object.keys(callers);
    if (row.create)
      expect(await statuses(callers, 'POST', at(row.path))).toEqual(outcomes(names, row.create));
    if (row.list)
      expect(await statuses(callers, 'GET', at(row.path))).toEqual(outcomes(names, row.list));
  };

  describe('organization children', () => {
    const rows: Row[] = [
      {
        name: 'contacts: managers create, every member lists',
        path: '/contacts',
        create: managers,
        list: members,
      },
      {
        name: 'integrations: managers create, every member lists',
        path: '/integrations',
        create: managers,
        list: members,
      },
      {
        name: 'webhook subscriptions: operators create, every member lists',
        path: '/webhookSubscriptions',
        create: operators,
        list: members,
      },
      {
        name: 'segments: managers create, every member lists',
        path: '/segments',
        create: managers,
        list: members,
      },
      {
        name: 'segment estimateReach: managers',
        path: '/segments/estimateReach',
        create: managers,
      },
      { name: 'auth providers: only owners create', path: '/authProviders', create: ['owner'] },
      {
        name: "tokens: owners and admins list the organization's tokens (Aron, 2026-10-30)",
        path: '/tokens',
        list: ['owner', 'admin'],
      },
    ];

    for (const row of rows)
      it(row.name, () =>
        expectRow({ ...org, outsider }, (path) => `/organization/${organization.id}${path}`, row),
      );
  });

  describe('space children', () => {
    const withOrgOwner = (callers: string[]) => [...callers, 'orgOwnerNoSeat'];
    const rows: Row[] = [
      {
        name: 'contacts: space managers and org owners create; space members list',
        path: '/contacts',
        create: withOrgOwner(managers),
        list: withOrgOwner(members),
      },
      {
        name: 'integrations: space managers and org owners create; space members list',
        path: '/integrations',
        create: withOrgOwner(managers),
        list: withOrgOwner(members),
      },
      {
        name: 'webhook subscriptions: space operators create; space members list',
        path: '/webhookSubscriptions',
        create: withOrgOwner(operators),
        list: withOrgOwner(members),
      },
      {
        name: 'segments: space managers and org owners create; space members list',
        path: '/segments',
        create: withOrgOwner(managers),
        list: withOrgOwner(members),
      },
      {
        name: 'segment reach: space managers and org owners',
        path: '/segments/estimateReach',
        create: withOrgOwner(managers),
      },
      {
        name: "tokens: the space's owners and admins (and org owners) list",
        path: '/tokens',
        list: withOrgOwner(['owner', 'admin']),
      },
    ];

    for (const row of rows)
      it(row.name, () =>
        expectRow(
          {
            ...spc,
            orgOwnerNoSeat: noSeat.owner,
            orgAdminNoSeat: noSeat.admin,
            outsider: spaceOutsider,
          },
          (path) => `/space/${space.id}${path}`,
          row,
        ),
      );
  });

  describe('my children (/me)', () => {
    let callers: Record<string, Headers>;
    const memberTokenOutcome = { memberToken: 'unauthenticated' };

    beforeEach(async () => {
      const { entity: organizationUser } = await createOrganizationUser(
        { role: 'owner' },
        { organization },
      );
      const { rawKey } = await createKeyedToken(
        { ownerModel: 'OrganizationUser', role: 'owner' },
        { organizationUser },
      );
      callers = {
        user: await jwt((await createUser()).entity),
        ownerToken: await userToken((await createUser()).entity, 'owner'),
        viewerToken: await userToken((await createUser()).entity, 'viewer'),
        memberToken: bearer(rawKey),
      };
    });

    const rows = [
      {
        name: 'creates need operate on me',
        method: 'POST',
        paths: [
          '/contacts',
          '/flows',
          '/integrations',
          '/webhookSubscriptions',
          '/segments',
          '/segments/estimateReach',
        ],
        passing: ['user', 'ownerToken'],
      },
      {
        name: 'lists need read on me',
        method: 'GET',
        paths: ['/contacts', '/integrations', '/webhookSubscriptions'],
        passing: ['user', 'ownerToken', 'viewerToken'],
      },
      {
        name: 'my tokens: own on me',
        method: 'GET',
        paths: ['/tokens'],
        passing: ['user', 'ownerToken'],
      },
    ] as const;

    for (const row of rows)
      it(row.name, async () => {
        for (const path of row.paths)
          expect([path, await statuses(callers, row.method, `/me${path}`)]).toEqual([
            path,
            outcomes(Object.keys(callers), [...row.passing], memberTokenOutcome),
          ]);
      });
  });

  describe('attempts to get around it', () => {
    it("a body naming another owner changes nothing: the check is on the route's owner", async () => {
      const { entity: other } = await createOrganization();
      const postWithBody = (headers: Headers, body: Record<string, unknown>) =>
        app.request(`/api/v1/organization/${organization.id}/contacts`, {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
      const { context } = await createOrganizationUser({ role: 'owner' }, { organization: other });
      const otherOwner = await jwt(context.user);

      const validContact = {
        type: 'linkedin',
        value: { url: `https://linkedin.com/in/contact-${nextFactorySequenceNumber()}` },
      };
      expect(
        (
          await postWithBody(org.admin, {
            ...validContact,
            ownerModel: 'Organization',
            organizationId: other.id,
          })
        ).status,
      ).toBe(422);
      expect(
        (
          await postWithBody(otherOwner, {
            ...validContact,
            ownerModel: 'Organization',
            organizationId: other.id,
          })
        ).status,
      ).toBe(422);

      const created = await postWithBody(org.admin, validContact);
      expect(created.status).toBe(201);
      expect(
        ((await created.json()) as { data: { organizationId: string } }).data.organizationId,
      ).toBe(organization.id);
      expect((await postWithBody(otherOwner, validContact)).status).toBe(403);
    });

    it('rejects malformed bodies with 422 for authenticated callers and 401 for anonymous callers before body parsing', async () => {
      const anonymous = await app.request(`/api/v1/organization/${organization.id}/contacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(anonymous.status).toBe(401);

      const outsiderMalformed = await app.request(
        `/api/v1/organization/${organization.id}/contacts`,
        {
          method: 'POST',
          headers: { ...outsider, 'content-type': 'application/json' },
          body: JSON.stringify({}),
        },
      );
      expect(outsiderMalformed.status).toBe(422);
    });

    it('a WS subscribe probe answers as the route does', async () => {
      const probe = async (headers: Headers) =>
        (
          await app.request(`/api/v1/organization/${organization.id}/contacts`, {
            headers: { ...headers, [AUTH_PROBE_HEADER]: AUTH_PROBE_SECRET },
          })
        ).status;
      expect(await probe(org.viewer)).toBe(204);
      expect(await probe(await anOutsider())).toBe(403);
    });

    it("a member's stored actions at another organization open nothing here", async () => {
      const { entity: other } = await createOrganization();
      const { context } = await createOrganizationUser(
        {
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:Organization',
              anchor: { resource: 'db:Organization', id: other.id },
              actions: { manage: true },
            }),
          ],
        },
        { organization: other },
      );
      await createOrganizationUser({ role: 'viewer' }, { organization, user: context.user });
      const headers = await jwt(context.user);
      expect(await gate(headers, 'POST', `/organization/${organization.id}/contacts`)).toBe(
        'denied',
      );
      expect(await gate(headers, 'POST', `/organization/${other.id}/contacts`)).toBe('passes');
    });

    it("an entitlement stored on one member and anchored at the user's other organization opens nothing there", async () => {
      const { entity: other } = await createOrganization();
      const contactsHere = toEntitlementInput({
        resource: 'db:Contact',
        anchor: { resource: 'db:Organization', id: organization.id, path: 'organization' },
        actions: { create: true },
      });
      const { context } = await createOrganizationUser(
        { role: 'viewer', entitlements: [contactsHere] },
        { organization: other },
      );
      await createOrganizationUser({ role: 'viewer' }, { organization, user: context.user });
      expect(
        await gate(await jwt(context.user), 'POST', `/organization/${organization.id}/contacts`),
      ).toBe('denied');
    });

    it('an entitlement anchored at another organization opens nothing here', async () => {
      const { entity: other } = await createOrganization();
      const { context } = await createOrganizationUser({ role: 'owner' }, { organization: other });
      await createOrganizationUser({ role: 'viewer' }, { organization, user: context.user });
      const { rawKey } = await createKeyedToken(
        {
          ownerModel: 'User',
          role: 'viewer',
          entitlements: [
            toEntitlementInput({
              resource: 'db:Contact',
              anchor: { resource: 'db:Organization', id: other.id, path: 'organization' },
              actions: { create: true },
            }),
          ],
        },
        { user: context.user },
      );
      const headers = bearer(rawKey);
      expect(await gate(headers, 'POST', `/organization/${organization.id}/contacts`)).toBe(
        'denied',
      );
      expect(await gate(headers, 'POST', `/organization/${other.id}/contacts`)).toBe('passes');
    });

    it("a pseudo record's empty id never matches a grant keyed by a real row's id", async () => {
      const { entity: contact } = await createContact(
        { ownerModel: 'Organization', organizationId: organization.id },
        { organization },
      );
      const permix = createPermissions();
      await permix.setup({ resource: 'db:Contact', id: contact.id, actions: { create: true } });
      const [pseudoRecord] = pseudoRecordsBelowAnchor(
        schemaMap,
        'db:Contact',
        'organization',
        'db:Organization',
        organization,
        { field: 'ownerModel', operator: 'equals', value: 'Organization' },
      );
      const pseudo = await hydrate('contact', { id: '', ...pseudoRecord } as HydratedRecord);
      expect(pseudo.id).toBe('');
      expect(check(permix, 'contact', pseudo, 'create')).toBe(false);
      expect(check(permix, 'contact', { ...pseudo, id: contact.id }, 'create')).toBe(true);
    });
  });
});

describe("pseudoRecordsBelowAnchor places a child under its owner along the owner's relation", () => {
  const under = (child: string, owner: string, record: Record<string, unknown>, kind?: string) =>
    pseudoRecordsBelowAnchor(
      schemaMap,
      resourceOfModel(child),
      owner,
      resourceOfModel(owner),
      record,
      kind ? { field: 'ownerModel', operator: 'equals', value: kind } : undefined,
    );

  it('a polymorphic child carries the pinned kind and the owner keys', () => {
    const space = { id: 's1', organizationId: 'o1' };
    expect(under('integration', 'space', space, 'Space')).toEqual([
      { ownerModel: 'Space', organizationId: 'o1', spaceId: 's1', space },
    ]);
    const user = { id: 'u1' };
    expect(under('contact', 'user', user, 'User')).toEqual([
      { ownerModel: 'User', userId: 'u1', user },
    ]);
    const member = { id: 'm1', organizationId: 'o1', userId: 'u1' };
    expect(under('token', 'organizationUser', member, 'OrganizationUser')).toEqual([
      {
        ownerModel: 'OrganizationUser',
        organizationId: 'o1',
        userId: 'u1',
        organizationUser: member,
      },
    ]);
  });

  it('a plain child carries the single relation to its owner', () => {
    const organization = { id: 'o1' };
    expect(under('authProvider', 'organization', organization)).toEqual([
      { organizationId: 'o1', organization },
    ]);
  });

  it('an owner the child cannot have places nothing', () => {
    expect(under('flow', 'organization', { id: 'o1' })).toEqual([]);
    expect(under('contact', 'integration', { id: 'i1' })).toEqual([]);
  });
});

describe('validateSubmodelPermission on a route with no submodel is a configuration error', () => {
  it('throws on the request', async () => {
    const routeArgs = resolveRouteArgs('read', {
      model: Modules.organization,
      public: true,
      responseSchema: z.object({}),
    });
    const context = {
      get: (key: string) => (key === 'routeArgs' ? routeArgs : undefined),
    } as unknown as Parameters<ReturnType<typeof validateSubmodelPermission>>[0];
    await expect(validateSubmodelPermission('read')(context, async () => {})).rejects.toThrow(
      'pseudoRecordOfSubmodel needs a route with a model submodel',
    );
  });
});
