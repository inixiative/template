import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { db } from '@template/db';
import {
  CommunicationReasonCode,
  CommunicationStatus,
  ContactOwnerModel,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCommunicationLog,
  createContact,
  createEmailTemplate,
  createInquiry,
  createOrganization,
  createOrganizationUser,
  createSpace,
  createSpaceUser,
  createTag,
  createTagAttachment,
  createTagCategory,
  createUser,
} from '@template/db/test';
import type { EmailClient, SendEmailOptions, SendEmailResult } from '@template/email/client/types';
import { EmailProviderError } from '@template/email/errors/EmailProviderError';
import { saveEmailTemplate } from '@template/email/render';
import { omit } from 'es-toolkit';
import { emailRegistry, emailVerifier } from '#/lib/email';
import { type DeliverEmailPayload, deliverEmailMessage } from '#/lib/email/deliverEmailMessage';

const ADAPTER = 'claim-policy-recorder';
const TEMPLATE = 'claim-policy-template';

const documentMjml = (content: string) =>
  `<mjml><mj-body><mj-section><mj-column>${content}</mj-column></mj-section></mj-body></mjml>`;

const providerError = (
  classification: EmailProviderError['classification'],
  status: number | null,
) =>
  new EmailProviderError(
    'Resend',
    classification,
    status,
    `code_${classification}`,
    `${classification} failure`,
  );

describe('deliverEmailMessage — claim policy', () => {
  const attempts: SendEmailOptions[] = [];
  const outcomes: Array<Error | SendEmailResult> = [];
  const waits: number[] = [];
  const sleep = async (ms: number): Promise<void> => {
    waits.push(ms);
  };

  let fan: { id: string };

  beforeEach(() => {
    const recorder: EmailClient = {
      send: async (options) => {
        attempts.push(options);
        const outcome = outcomes.shift();
        if (outcome instanceof Error) throw outcome;
        return outcome ?? { id: `sent-${attempts.length}`, success: true };
      },
      sendBatch: async (batch) => batch.map((_, i) => ({ id: `batch-${i}`, success: true })),
    };
    emailRegistry.register(ADAPTER, recorder);
  });

  beforeEach(async () => {
    fan = (await createUser({ email: 'fan@example.com' })).entity;
    await saveEmailTemplate({
      slug: TEMPLATE,
      name: 'Claim policy',
      subject: 'Hi',
      kind: 'system',
      mjml: documentMjml('<mj-text>Hello</mj-text>'),
      ownerModel: 'default',
    });
  });

  afterEach(async () => {
    attempts.length = 0;
    outcomes.length = 0;
    waits.length = 0;
    await cleanupTouchedTables(db);
  });

  afterEach(async () => {
    emailRegistry.unregister(ADAPTER);
    await cleanupTouchedTables(db);
  });

  const createLog = async (data: Parameters<typeof createCommunicationLog>[0] = {}) =>
    (await createCommunicationLog({ senderModel: 'platform', address: 'fan@example.com', ...data }))
      .entity;

  const payloadFor = (logId: string, template = TEMPLATE): DeliverEmailPayload => ({
    template,
    sender: { type: 'platform' },
    recipientId: fan.id,
    data: {},
    communicationLogId: logId,
  });

  const rowOf = (id: string) => db.communicationLog.findUniqueOrThrow({ where: { id } });

  it('sends with the communication log id as the provider idempotency key', async () => {
    const log = await createLog();

    await deliverEmailMessage(payloadFor(log.id), { sleep });

    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.idempotencyKey).toBe(log.id);
    expect((await rowOf(log.id)).status).toBe(CommunicationStatus.sent);
  });

  it('retries a rate limit and a 5xx inside the claim with exponential backoff, then sends', async () => {
    const log = await createLog();
    outcomes.push(providerError('rate_limit', 429), providerError('transient', 503));

    await deliverEmailMessage(payloadFor(log.id), { sleep });

    expect(attempts).toHaveLength(3);
    expect(waits).toEqual([2_000, 4_000]);
    const row = await rowOf(log.id);
    expect(row.status).toBe(CommunicationStatus.sent);
    expect(row.reasonCode).toBeNull();
  });

  it('records rate_limit_exhausted after five retries and does not throw', async () => {
    const log = await createLog();
    for (let i = 0; i < 6; i++) outcomes.push(providerError('rate_limit', 429));

    await deliverEmailMessage(payloadFor(log.id), { sleep });

    expect(attempts).toHaveLength(6);
    expect(waits).toEqual([2_000, 4_000, 8_000, 16_000, 32_000]);
    const row = await rowOf(log.id);
    expect(row.status).toBe(CommunicationStatus.failed);
    expect(row.reasonCode).toBe(CommunicationReasonCode.rate_limit_exhausted);
  });

  it.each([
    ['ambiguous', 408, CommunicationReasonCode.ambiguous_timeout],
    ['ambiguous', null, CommunicationReasonCode.ambiguous_timeout],
    ['quota', 429, CommunicationReasonCode.quota_exceeded],
    ['validation', 422, CommunicationReasonCode.validation],
    ['auth', 401, CommunicationReasonCode.auth],
  ] as const)('closes a %s failure (status %p) on the first attempt as %s', async (classification, status, reason) => {
    const log = await createLog();
    outcomes.push(providerError(classification, status));

    await deliverEmailMessage(payloadFor(log.id), { sleep });

    expect(attempts).toHaveLength(1);
    expect(waits).toEqual([]);
    const row = await rowOf(log.id);
    expect(row.status).toBe(CommunicationStatus.failed);
    expect(row.reasonCode).toBe(reason);
  });

  it.each([
    CommunicationStatus.failed,
    CommunicationStatus.sending,
    CommunicationStatus.sent,
    CommunicationStatus.suppressed,
    CommunicationStatus.undeliverable,
  ])('never reopens a %s row', async (status) => {
    const log = await createLog({ status });

    await deliverEmailMessage(payloadFor(log.id), { sleep });

    expect(attempts).toHaveLength(0);
    expect((await rowOf(log.id)).status).toBe(status);
  });

  it('suppresses a send whose contact was removed since it was queued, without asking the verifier', async () => {
    const { entity: user } = await createUser();
    const { entity: contact } = await createContact(
      { ownerModel: ContactOwnerModel.User },
      { user },
    );
    const log = await createLog({ recipientContactId: contact.id });
    await db.contact.update({ where: { id: contact.id }, data: { deletedAt: new Date() } });
    const verify = spyOn(emailVerifier, 'verify');

    try {
      await deliverEmailMessage(payloadFor(log.id), { sleep });

      expect(verify).not.toHaveBeenCalled();
      expect(attempts).toHaveLength(0);
      expect((await rowOf(log.id)).status).toBe(CommunicationStatus.suppressed);
    } finally {
      verify.mockRestore();
    }
  });

  it('closes a render failure as render_failed without sending', async () => {
    const log = await createLog();

    await deliverEmailMessage(payloadFor(log.id, 'missing-template'), { sleep });

    expect(attempts).toHaveLength(0);
    const row = await rowOf(log.id);
    expect(row.status).toBe(CommunicationStatus.failed);
    expect(row.reasonCode).toBe(CommunicationReasonCode.render_failed);
  });

  it('leaves the row queued and throws when an infrastructure dependency fails before the claim', async () => {
    const log = await createLog();
    const verify = spyOn(emailVerifier, 'verify').mockImplementation(async () => {
      throw new Error('verifier unavailable');
    });

    try {
      await expect(deliverEmailMessage(payloadFor(log.id), { sleep })).rejects.toThrow(
        'verifier unavailable',
      );
    } finally {
      verify.mockRestore();
    }

    expect(attempts).toHaveLength(0);
    const row = await rowOf(log.id);
    expect(row.status).toBe(CommunicationStatus.queued);
    expect(row.reasonCode).toBeNull();
  });
});

describe('deliverEmailMessage — the recipient is read through the lens at send time', () => {
  const sent: SendEmailOptions[] = [];
  const sleep = async (): Promise<void> => {};
  const RENDER_ADAPTER = 'send-time-recipient';

  beforeEach(() => {
    emailRegistry.register(RENDER_ADAPTER, {
      send: async (options) => {
        sent.push(options);
        return { id: `sent-${sent.length}`, success: true };
      },
      sendBatch: async (batch) => batch.map((_, i) => ({ id: `batch-${i}`, success: true })),
    });
  });

  afterEach(async () => {
    sent.length = 0;
    await cleanupTouchedTables(db);
  });

  afterEach(async () => {
    emailRegistry.unregister(RENDER_ADAPTER);
    await cleanupTouchedTables(db);
  });

  const saveTemplate = (slug: string, content: string, owner: Record<string, unknown> = {}) => {
    const input = {
      slug,
      name: slug,
      subject: 'Hi',
      kind: 'system' as const,
      mjml: documentMjml(`<mj-text>${content}</mj-text>`),
      ownerModel: 'default' as const,
      ...owner,
    };
    return content.includes('{{#component:')
      ? saveEmailTemplate(input)
      : createEmailTemplate(input);
  };

  const deliver = async (
    template: string,
    recipientId: string,
    sender: DeliverEmailPayload['sender'] = { type: 'platform' },
    data: Record<string, unknown> = {},
    extra: Pick<DeliverEmailPayload, 'targeting' | 'cc' | 'bcc'> & {
      recipientContactId?: string;
    } = {},
  ) => {
    const log = (
      await createCommunicationLog({
        senderModel: 'platform',
        address: `${recipientId}@example.com`,
        ...(extra.recipientContactId && { recipientContactId: extra.recipientContactId }),
      })
    ).entity;
    await deliverEmailMessage(
      {
        template,
        sender,
        recipientId,
        data,
        communicationLogId: log.id,
        ...omit(extra, ['recipientContactId']),
      },
      { sleep },
    );
    return db.communicationLog.findUniqueOrThrow({ where: { id: log.id } });
  };

  it('renders the recipient as the database holds them when the job runs, not when it was queued', async () => {
    await saveTemplate('send-time-name', 'Hello {{recipient.name}}');
    const { entity: user } = await createUser({ name: 'Queued Name' });
    await db.user.update({ where: { id: user.id }, data: { name: 'Current Name' } });

    const row = await deliver('send-time-name', user.id);

    expect(row.status).toBe(CommunicationStatus.sent);
    expect(sent[0]?.html).toContain('Hello Current Name');
    expect(sent[0]?.html).not.toContain('Queued Name');
    expect(sent[0]?.to).toBe(user.email);
  });

  it('closes a send whose recipient no longer resolves as not_found, without sending', async () => {
    await saveTemplate('send-time-gone', 'Hello {{recipient.name}}');

    const row = await deliver('send-time-gone', Bun.randomUUIDv7());

    expect(sent).toHaveLength(0);
    expect(row.status).toBe(CommunicationStatus.failed);
    expect(row.reasonCode).toBe(CommunicationReasonCode.not_found);
  });

  it("an organization's send shows only its own member row of a recipient who belongs to two", async () => {
    const { entity: mine } = await createOrganization({ name: 'Sending Org' });
    const { entity: theirs } = await createOrganization({ name: 'Other Org' });
    const { entity: user } = await createUser();
    await createOrganizationUser({ role: 'admin' }, { user, organization: mine });
    await createOrganizationUser({ role: 'member' }, { user, organization: theirs });
    await saveTemplate(
      'org-memberships',
      '{{#each recipient.organizationUsers as=m}}[{{m.organization.name}}:{{m.role}}]{{/each}}',
    );

    const row = await deliver('org-memberships', user.id, {
      type: 'Organization',
      organizationId: mine.id,
    });

    expect(row.status).toBe(CommunicationStatus.sent);
    expect(sent[0]?.html).toContain('[Sending Org:admin]');
    expect(sent[0]?.html).not.toContain('Other Org');
    expect(sent[0]?.html).not.toContain(':member]');
  });

  it("an organization's default lens shows its members, and its spaces' only when the lens turns them on", async () => {
    const { entity: organization } = await createOrganization({ name: 'Org Default' });
    const { entity: space } = await createSpace({ name: 'Org Space' }, { organization });
    const { entity: user } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      { role: 'admin' },
      { user, organization },
    );
    await createSpaceUser({ role: 'owner' }, { user, organization, space, organizationUser });
    await saveTemplate('org-default-spaces', 'PLATFORM');
    await saveTemplate(
      'org-default-spaces',
      '{{#each recipient.spaceUsers as=m}}[{{m.space.name}}]{{/each}}',
      { ownerModel: 'Organization', organizationId: organization.id },
    );

    const row = await deliver('org-default-spaces', user.id, {
      type: 'Organization',
      organizationId: organization.id,
    });

    expect(row.status).toBe(CommunicationStatus.sent);
    expect(sent[0]?.html).toContain('PLATFORM');
    expect(sent[0]?.html).not.toContain('[Org Space]');
  });

  it("a space sending with its organization's template shows that space's member row only", async () => {
    const { entity: organization } = await createOrganization({ name: 'Parent Org' });
    const { entity: space } = await createSpace({ name: 'Sending Space' }, { organization });
    const { entity: sibling } = await createSpace({ name: 'Sibling Space' }, { organization });
    const { entity: user } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      { role: 'member' },
      { user, organization },
    );
    await createSpaceUser({ role: 'owner' }, { user, organization, space, organizationUser });
    await createSpaceUser(
      { role: 'viewer' },
      { user, organization, space: sibling, organizationUser },
    );
    await saveTemplate('space-memberships', 'PLATFORM');
    await saveTemplate(
      'space-memberships',
      '{{#each recipient.spaceUsers as=m}}[{{m.space.name}}:{{m.role}}]{{/each}}',
      { ownerModel: 'Organization', organizationId: organization.id, inheritToSpaces: true },
    );

    const row = await deliver('space-memberships', user.id, {
      type: 'Space',
      spaceId: space.id,
      organizationId: organization.id,
    });

    expect(row.status).toBe(CommunicationStatus.sent);
    expect(row.emailTemplateId).not.toBeNull();
    expect(sent[0]?.html).toContain('[Sending Space:owner]');
    expect(sent[0]?.html).not.toContain('Sibling Space');
  });

  it("a space's default lens leaves organization members off, so a template reading them falls back to the platform's", async () => {
    const { entity: organization } = await createOrganization({ name: 'Default Org' });
    const { entity: space } = await createSpace({ name: 'Default Space' }, { organization });
    const { entity: user } = await createUser();
    await createOrganizationUser({ role: 'member' }, { user, organization });
    await saveTemplate('space-default-org', 'PLATFORM');
    await saveTemplate(
      'space-default-org',
      '{{#each recipient.organizationUsers as=o}}[{{o.organization.name}}]{{/each}}',
      { ownerModel: 'Organization', organizationId: organization.id, inheritToSpaces: true },
    );

    const row = await deliver('space-default-org', user.id, {
      type: 'Space',
      spaceId: space.id,
      organizationId: organization.id,
    });

    expect(row.status).toBe(CommunicationStatus.sent);
    expect(sent[0]?.html).toContain('PLATFORM');
    expect(sent[0]?.html).not.toContain('[Default Org]');
  });

  it("a space whose lens widens to its organization renders the organization's and sibling spaces' members, never another organization's", async () => {
    const { entity: organization } = await createOrganization({ name: 'Parent Org' });
    const { entity: other } = await createOrganization({ name: 'Other Org' });
    const { entity: space } = await createSpace({ name: 'Lens Space' }, { organization });
    const { entity: sibling } = await createSpace({ name: 'Sibling Space' }, { organization });
    const { entity: foreign } = await createSpace(
      { name: 'Foreign Space' },
      { organization: other },
    );
    const { entity: user } = await createUser();
    const { entity: organizationUser } = await createOrganizationUser(
      { role: 'admin' },
      { user, organization },
    );
    const { entity: otherUser } = await createOrganizationUser(
      { role: 'member' },
      { user, organization: other },
    );
    await createSpaceUser(
      { role: 'viewer' },
      { user, organization, space: sibling, organizationUser },
    );
    await createSpaceUser(
      { role: 'owner' },
      { user, organization: other, space: foreign, organizationUser: otherUser },
    );
    await saveTemplate('space-lens-org', 'PLATFORM');
    await saveTemplate(
      'space-lens-org',
      '{{#each recipient.organizationUsers as=o}}[{{o.organization.name}}:{{o.role}}]{{/each}}|{{#each recipient.spaceUsers as=m}}[{{m.space.name}}:{{m.role}}]{{/each}}',
      {
        ownerModel: 'Organization',
        organizationId: organization.id,
        inheritToSpaces: true,
        lens: {
          recipient: {
            picks: ['id', 'name', 'email'],
            relations: {
              organizationUsers: {
                picks: ['role'],
                relations: { organization: { picks: ['id', 'name'] } },
              },
              spaceUsers: { picks: ['role'], relations: { space: { picks: ['id', 'name'] } } },
            },
          },
        },
      },
    );

    const row = await deliver('space-lens-org', user.id, {
      type: 'Space',
      spaceId: space.id,
      organizationId: organization.id,
    });

    expect(row.status).toBe(CommunicationStatus.sent);
    expect(sent[0]?.html).toContain('[Parent Org:admin]');
    expect(sent[0]?.html).toContain('[Sibling Space:viewer]');
    expect(sent[0]?.html).not.toContain('Other Org');
    expect(sent[0]?.html).not.toContain('Foreign Space');
  });

  describe('the data entity is read through the data lens at send time', () => {
    const INVITE = 'inquiry-invite-organization-user';

    const inviteFrom = async (organizationName: string) => {
      const { entity: organization } = await createOrganization({ name: organizationName });
      const { entity: user } = await createUser();
      const { entity: contact } = await createContact(
        { ownerModel: 'User', userId: user.id },
        { user },
      );
      const { entity: inquiry } = await createInquiry({
        sourceModel: 'Organization',
        targetModel: 'User',
        content: { role: 'member' },
        sourceOrganizationId: organization.id,
        targetUserId: user.id,
      });
      return { organization, user, contact, inquiry };
    };

    const saveOverride = (organizationId: string) =>
      saveTemplate(
        INVITE,
        'Join [{{data.sourceOrganization.name}}] as {{data.content.role}} {{system.unsubscribeUrl}}',
        {
          kind: 'activity',
          ownerModel: 'Organization',
          organizationId,
        },
      );

    it("an organization's override renders its own organization's name, read when the send runs", async () => {
      const { organization, user, contact, inquiry } = await inviteFrom('Inviting Org');
      await saveOverride(organization.id);

      const row = await deliver(
        INVITE,
        user.id,
        { type: 'Organization', organizationId: organization.id },
        { id: inquiry.id, sourceOrganization: { name: 'Queued Name' } },
        { recipientContactId: contact.id },
      );

      expect(row.status).toBe(CommunicationStatus.sent);
      expect(row.emailTemplateId).not.toBeNull();
      expect(sent[0]?.html).toContain('Join [Inviting Org] as member');
      expect(sent[0]?.html).not.toContain('Queued Name');
    });

    it("never renders another organization's name the override's clamp hides", async () => {
      const { inquiry, user } = await inviteFrom('Hidden Org');
      const { entity: sending } = await createOrganization({ name: 'Sending Org' });
      await saveOverride(sending.id);

      const row = await deliver(
        INVITE,
        user.id,
        { type: 'Organization', organizationId: sending.id },
        { id: inquiry.id, sourceOrganization: { name: 'Hidden Org' } },
      );

      expect(sent).toHaveLength(0);
      expect(row.status).toBe(CommunicationStatus.failed);
      expect(row.reasonCode).toBe(CommunicationReasonCode.render_failed);
      expect(row.error).toContain('Template not found');
    });

    it('fails a send whose payload carries no data id, without sending or retrying', async () => {
      const { organization, user } = await inviteFrom('No Id Org');
      await saveOverride(organization.id);

      const row = await deliver(INVITE, user.id, {
        type: 'Organization',
        organizationId: organization.id,
      });

      expect(sent).toHaveLength(0);
      expect(row.status).toBe(CommunicationStatus.failed);
      expect(row.reasonCode).toBe(CommunicationReasonCode.render_failed);
    });

    it('closes a send whose data entity no longer resolves as not_found, without sending', async () => {
      const { organization, user } = await inviteFrom('Gone Org');
      await saveOverride(organization.id);

      const row = await deliver(
        INVITE,
        user.id,
        { type: 'Organization', organizationId: organization.id },
        { id: Bun.randomUUIDv7() },
      );

      expect(sent).toHaveLength(0);
      expect(row.status).toBe(CommunicationStatus.failed);
      expect(row.reasonCode).toBe(CommunicationReasonCode.not_found);
    });
  });

  describe("a fallback keeps the primary template's bound", () => {
    it('a recipient outside the primary lens is not sent the platform fallback either', async () => {
      const { entity: organization } = await createOrganization({ name: 'Bound Org' });
      const { entity: outsider } = await createUser({ name: 'Outsider' });
      await saveTemplate('bound-fallback', 'PLATFORM');
      await saveTemplate(
        'bound-fallback',
        '{{#component:bound-promo}}<mj-text>promo</mj-text>{{/component:bound-promo}}',
        {
          ownerModel: 'Organization',
          organizationId: organization.id,
          lens: {
            recipient: {
              picks: ['id', 'name', 'email'],
              where: { field: 'name', operator: 'equals', value: 'Insider' },
            },
          },
        },
      );
      await db.emailComponent.updateManyAndReturn({
        where: { slug: 'bound-promo', organizationId: organization.id },
        data: { deletedAt: new Date() },
      });

      const row = await deliver('bound-fallback', outsider.id, {
        type: 'Organization',
        organizationId: organization.id,
      });

      expect(sent).toHaveLength(0);
      expect(row.status).toBe(CommunicationStatus.failed);
      expect(row.reasonCode).toBe(CommunicationReasonCode.not_found);
    });

    it("the platform fallback renders through the primary owner's clamps", async () => {
      const { entity: organization } = await createOrganization({ name: 'Clamp Org' });
      const { entity: user } = await createUser({ name: 'Insider' });
      const { entity: tagCategory } = await createTagCategory(
        { ownerModel: 'Organization' },
        { organization },
      );
      const { entity: mine } = await createTag(
        { name: 'clamp-mine', ownerModel: 'Organization' },
        { organization, tagCategory },
      );
      await createTagAttachment({ resourceModel: 'User' }, { user, tag: mine });
      await saveTemplate(
        'clamp-fallback',
        '{{#each recipient.tagAttachments as=t}}[{{t.tag.name}}]{{/each}}',
      );
      await saveTemplate(
        'clamp-fallback',
        '{{#component:clamp-promo}}<mj-text>promo</mj-text>{{/component:clamp-promo}}',
        { ownerModel: 'Organization', organizationId: organization.id },
      );
      await db.emailComponent.updateManyAndReturn({
        where: { slug: 'clamp-promo', organizationId: organization.id },
        data: { deletedAt: new Date() },
      });

      const row = await deliver('clamp-fallback', user.id, {
        type: 'Organization',
        organizationId: organization.id,
      });

      expect(row.status).toBe(CommunicationStatus.sent);
      expect(sent[0]?.html).toContain('[clamp-mine]');
    });
  });

  describe('targeting, copies and the address are read when the send runs', () => {
    it('closes a send whose recipient no longer matches the registry targeting as not_found', async () => {
      await saveTemplate('send-time-targeting', 'Hello');
      const { entity: user } = await createUser({ name: 'Was Targeted' });
      await db.user.update({ where: { id: user.id }, data: { name: 'Moved On' } });

      const row = await deliver('send-time-targeting', user.id, undefined, undefined, {
        targeting: { field: 'name', operator: 'equals', value: 'Was Targeted' },
      });

      expect(sent).toHaveLength(0);
      expect(row.status).toBe(CommunicationStatus.failed);
      expect(row.reasonCode).toBe(CommunicationReasonCode.not_found);
    });

    it('resolves cc at send through the lens, to the address the copy holds now', async () => {
      await saveTemplate('send-time-cc', 'Hello');
      const { entity: user } = await createUser();
      const { entity: manager } = await createUser();
      const current = `current-${manager.id}@example.com`;
      await db.user.update({ where: { id: manager.id }, data: { email: current } });

      await deliver('send-time-cc', user.id, undefined, undefined, {
        cc: { field: 'id', operator: 'equals', value: manager.id },
      });

      expect(sent[0]?.cc).toEqual([current]);
    });

    it("sends to the recipient's current address and records it on the log", async () => {
      await saveTemplate('send-time-address', 'Hello');
      const { entity: user } = await createUser();
      const current = `moved-${user.id}@example.com`;
      await db.user.update({ where: { id: user.id }, data: { email: current } });

      const row = await deliver('send-time-address', user.id);

      expect(sent[0]?.to).toBe(current);
      expect(row.address).toBe(current);
    });
  });
});
