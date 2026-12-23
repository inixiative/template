import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type {
  Contact,
  Organization,
  OrganizationUser,
  User,
} from '@template/db/generated/client/client';
import {
  cleanupTouchedTables,
  createContact,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createUser,
  nextFactorySequenceNumber,
  upsertContact,
} from '@template/db/test';
import { contactRouter } from '#/modules/contact';
import { meRouter } from '#/modules/me';
import { organizationRouter } from '#/modules/organization';
import { spaceRouter } from '#/modules/space';
import { createTestApp } from '#tests/createTestApp';
import { del, get, parseSuccessBody, patch, post } from '#tests/utils/request';

describe('Contact CRUD', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;
  let org: Organization;
  let orgUser: OrganizationUser;

  beforeEach(async () => {
    const { entity, context } = await createOrganizationUser({ role: 'admin' });
    orgUser = entity;
    user = context.user;
    org = context.organization;

    const harness = createTestApp({
      mockUser: user,
      mockOrganizationUsers: [orgUser],
      mount: [
        (app) => app.route('/api/v1/contact', contactRouter),
        (app) => app.route('/api/v1/me', meRouter),
      ],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  const e164 = () => `+1555${String(nextFactorySequenceNumber()).padStart(7, '0').slice(-7)}`;

  describe('POST /me/contacts', () => {
    it('creates a phone contact owned by the current user', async () => {
      const response = await fetch(
        post('/api/v1/me/contacts', {
          type: 'phone',
          value: { e164: e164(), country: 'US' },
        }),
      );
      const { data } = await parseSuccessBody<Contact>(response);
      expect(response.status).toBe(201);
      expect(data.userId).toBe(user.id);
      expect(data.ownerModel).toBe('User');
      expect(data.valueKey).toMatch(/^\+1555/);
    });

    it('rejects invalid phone country code (422 via hook)', async () => {
      const response = await fetch(
        post('/api/v1/me/contacts', {
          type: 'phone',
          value: { e164: e164(), country: 'ZZ' },
        }),
      );
      expect(response.status).toBe(422);
    });

    it('allows two users to claim the same linkedin handle (per-owner uniqueness)', async () => {
      const handle = `coowned${nextFactorySequenceNumber()}`;
      const first = await fetch(
        post('/api/v1/me/contacts', {
          type: 'linkedin',
          value: { classifier: 'personal', handle },
        }),
      );
      expect(first.status).toBe(201);

      const { entity: otherUser } = await createUser();
      const otherHarness = createTestApp({
        mockUser: otherUser,
        mount: [(app) => app.route('/api/v1/me', meRouter)],
      });
      const second = await otherHarness.fetch(
        post('/api/v1/me/contacts', {
          type: 'linkedin',
          value: { classifier: 'personal', handle },
        }),
      );
      expect(second.status).toBe(201);
    });

    it('owner can set permissionRules for whitelisted actions (read)', async () => {
      const response = await fetch(
        post('/api/v1/me/contacts', {
          type: 'email',
          value: { address: `share${nextFactorySequenceNumber()}@example.com` },
          permissionRules: { read: { all: [] } },
        }),
      );
      const { data } = await parseSuccessBody<Contact>(response);
      expect(response.status).toBe(201);
      expect(data.permissionRules).toEqual({ read: { all: [] } });
    });

    it.each([
      ['for an action a row cannot override', { delete: { all: [] } }],
      ['of a malformed shape', { read: { foo: 'bar' } }],
      ['that delegate back to their own action', { read: 'read' }],
    ])('rejects permissionRules %s (422)', async (_case, permissionRules) => {
      const response = await fetch(
        post('/api/v1/me/contacts', {
          type: 'email',
          value: { address: `rules${nextFactorySequenceNumber()}@example.com` },
          permissionRules,
        }),
      );
      expect(response.status).toBe(422);
    });

    // Note: same-owner duplicate detection via @@unique is currently a NO-OP
    // when the polymorphic FKs include NULLs (Postgres treats NULL as distinct).
    // Needs `NullsNotDistinct` or a per-ownerModel partial unique index — follow-up.
  });

  describe('GET /contact/:id', () => {
    it('reads own contact', async () => {
      const { entity: contact } = await createContact({
        userId: user.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `read${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(get(`/api/v1/contact/${contact.id}`));
      const { data } = await parseSuccessBody<Contact>(response);
      expect(response.status).toBe(200);
      expect(data.id).toBe(contact.id);
    });

    it('rejects reading another user contact (403)', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: contact } = await createContact({
        userId: otherUser.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `priv${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(get(`/api/v1/contact/${contact.id}`));
      expect(response.status).toBe(403);
    });

    it('grants read on another user contact when permissionRules.read passes', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: contact } = await createContact({
        userId: otherUser.id,
        ownerModel: 'User',
        type: 'website',
        value: { url: `https://pub${nextFactorySequenceNumber()}.example.com` },
        // Vacuously-true rule = open to any authenticated requester (server-authored only)
        permissionRules: { read: { all: [] } as never },
      });
      const response = await fetch(get(`/api/v1/contact/${contact.id}`));
      expect(response.status).toBe(200);
    });

    it('reads org contact as org member', async () => {
      const { entity: contact } = await createContact({
        organizationId: org.id,
        ownerModel: 'Organization',
        type: 'email',
        value: { address: `orgmail${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(get(`/api/v1/contact/${contact.id}`));
      expect(response.status).toBe(200);
    });
  });

  describe('PATCH /contact/:id', () => {
    it('updates own contact label + position', async () => {
      const { entity: contact } = await createContact({
        userId: user.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `upd${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(
        patch(`/api/v1/contact/${contact.id}`, { label: 'Work', position: 1 }),
      );
      const { data } = await parseSuccessBody<Contact>(response);
      expect(response.status).toBe(200);
      expect(data.label).toBe('Work');
      expect(data.position).toBe(1);
    });

    it('locks the contact made to mirror the user login against update (403)', async () => {
      const { entity: contact } = await createContact({
        userId: user.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `mirror${nextFactorySequenceNumber()}@example.com` },
        source: 'userCreation',
      });
      const response = await fetch(patch(`/api/v1/contact/${contact.id}`, { label: 'Changed' }));
      expect(response.status).toBe(403);
    });

    it('a permission rule that can hold on a missing value is malformed (422)', async () => {
      const { entity: contact } = await createContact({
        userId: user.id,
        ownerModel: 'User',
        type: 'website',
        value: { url: `https://rules${nextFactorySequenceNumber()}.example.com` },
      });
      const response = await fetch(
        patch(`/api/v1/contact/${contact.id}`, {
          permissionRules: { read: { rule: { field: 'label', operator: 'isEmpty' } } },
        }),
      );
      expect(response.status).toBe(422);
    });

    it('rejects updating another user contact (403)', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: contact } = await createContact({
        userId: otherUser.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `noupd${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(patch(`/api/v1/contact/${contact.id}`, { label: 'Hacked' }));
      expect(response.status).toBe(403);
    });
  });

  describe('DELETE /contact/:id', () => {
    it('deletes own contact', async () => {
      const { entity: contact } = await createContact({
        userId: user.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `del${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(del(`/api/v1/contact/${contact.id}`));
      expect(response.status).toBe(204);
      expect(await db.contact.findUnique({ where: { id: contact.id } })).toBeNull();
      const kept = await db.withDeleted(() => db.contact.findUnique({ where: { id: contact.id } }));
      expect(kept?.deletedAt).toBeInstanceOf(Date);
    });

    it('locks deleting the email mirroring the user login (403)', async () => {
      const { entity: contact } = await upsertContact(
        {
          userId_type_valueKey: {
            userId: user.id,
            type: 'email',
            valueKey: (user.email as string).toLowerCase(),
          },
        },
        {
          userId: user.id,
          ownerModel: 'User',
          type: 'email',
          value: { address: user.email as string },
          source: 'userCreation',
        },
      );
      const response = await fetch(del(`/api/v1/contact/${contact.id}`));
      expect(response.status).toBe(403);
    });

    it('rejects deleting another user contact (403)', async () => {
      const { entity: otherUser } = await createUser();
      const { entity: contact } = await createContact({
        userId: otherUser.id,
        ownerModel: 'User',
        type: 'email',
        value: { address: `nodel${nextFactorySequenceNumber()}@example.com` },
      });
      const response = await fetch(del(`/api/v1/contact/${contact.id}`));
      expect(response.status).toBe(403);
    });
  });

  describe('adding a contact that is already not-deleted', () => {
    it('answers 409 and leaves the not-deleted contact as it was', async () => {
      const address = `existing${nextFactorySequenceNumber()}@example.com`;
      const first = await parseSuccessBody<Contact>(
        await fetch(
          post('/api/v1/me/contacts', { type: 'email', value: { address }, label: 'Kept' }),
        ),
      );

      const again = await fetch(
        post('/api/v1/me/contacts', { type: 'email', value: { address }, label: 'Hijacked' }),
      );

      expect(again.status).toBe(409);
      expect(await db.contact.findUniqueOrThrow({ where: { id: first.data.id } })).toMatchObject({
        label: 'Kept',
      });
    });
  });

  describe('re-adding a deleted contact', () => {
    const readd = async (fetchFor: typeof fetch, createPath: string) => {
      const address = `readd${nextFactorySequenceNumber()}@example.com`;
      const first = await parseSuccessBody<Contact>(
        await fetchFor(post(createPath, { type: 'email', value: { address }, label: 'Old' })),
      );
      await db.contact.update({
        where: { id: first.data.id },
        data: { verifiedAt: new Date(), acceptedKinds: ['marketing'] },
      });
      expect((await fetchFor(del(`/api/v1/contact/${first.data.id}`))).status).toBe(204);

      const response = await fetchFor(
        post(createPath, { type: 'email', value: { address }, label: 'New' }),
      );
      const { data } = await parseSuccessBody<Contact>(response);
      expect(response.status).toBe(201);
      expect(data.id).toBe(first.data.id);
      expect(data.label).toBe('New');
      expect(data.deletedAt).toBeNull();
      expect(data.verifiedAt).toBeNull();
      expect(data.acceptedKinds).toEqual(['platform', 'activity']);
    };

    it('revives a user contact', async () => {
      await readd(fetch, '/api/v1/me/contacts');
    });

    it('revives an organization contact', async () => {
      const { entity: owner, context } = await createOrganizationUser({ role: 'owner' });
      const { fetch: ownerFetch } = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [owner],
        mount: [
          (app) => app.route('/api/v1/contact', contactRouter),
          (app) => app.route('/api/v1/organization', organizationRouter),
        ],
      });
      await readd(ownerFetch, `/api/v1/organization/${context.organization.id}/contacts`);
    });

    it('revives a space contact', async () => {
      const { entity: owner, context } = await createOrganizationUser({ role: 'owner' });
      const { entity: space } = await createSpace({}, { organization: context.organization });
      const { entity: spaceOwner } = await createSpaceUser(
        { role: 'owner' },
        { ...context, organizationUser: owner, space },
      );
      const { fetch: ownerFetch } = createTestApp({
        mockUser: context.user,
        mockOrganizationUsers: [owner],
        mockSpaceUsers: [spaceOwner],
        mount: [
          (app) => app.route('/api/v1/contact', contactRouter),
          (app) => app.route('/api/v1/space', spaceRouter),
        ],
      });
      await readd(ownerFetch, `/api/v1/space/${space.id}/contacts`);
    });
  });
});
