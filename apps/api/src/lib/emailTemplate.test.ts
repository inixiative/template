import { beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { Organization } from '@template/db/generated/client/client';
import {
  createEmailComponent,
  createEmailTemplate,
  createOrganization,
  createSegment,
  createTag,
  createTagCategory,
} from '@template/db/test';
import { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { renderEmailTemplateWithFallback } from '#/lib/emailTemplate';

const mjml = (content: string) =>
  `<mjml><mj-body><mj-section><mj-column><mj-text>${content}</mj-text></mj-column></mj-section></mj-body></mjml>`;

const save = (slug: string, content: string, subject = 'Hello {{recipient.name}}') =>
  createEmailTemplate({
    slug,
    name: slug,
    subject,
    kind: 'system',
    mjml: mjml(content),
    ownerModel: 'default',
  });

const saveForOrganization = (organizationId: string, slug: string, content: string) =>
  createEmailTemplate({
    slug,
    name: slug,
    subject: 'Hello {{recipient.name}}',
    kind: 'system',
    mjml: mjml(content),
    ownerModel: 'Organization',
    organizationId,
  });

const platform = { type: 'platform' } as const;
const given =
  <V>(vars: V) =>
  async () =>
    vars;
const variables = given({
  recipient: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
  data: {},
});

describe('renderEmailTemplateWithFallback — the registry entry decides what an issue does', () => {
  let organization: Organization;

  beforeEach(async () => {
    organization = (await createOrganization()).entity;
    await save('clean', 'Hi {{recipient.name}}');
    await save('holey', 'Hi {{recipient.name}} {{data.missing}}');
    await save('bad-subject', 'Hi {{recipient.name}}', 'Code {{data.code}}');
    await save('branded', 'Hi {{recipient.name}} from the platform');
    await saveForOrganization(
      organization.id,
      'branded',
      'Hi {{recipient.name}} {{data.brokenBrand}}',
    );
  });

  it('a clean render carries no issues', async () => {
    const rendered = await renderEmailTemplateWithFallback('clean', platform, variables);
    expect(rendered.slug).toBe('clean');
    expect(rendered.issues).toEqual([]);
    expect(rendered.mjml).toContain('Hi Ada');
  });

  it('the default is the platform tier: a broken branded template sends the unbranded one', async () => {
    const rendered = await renderEmailTemplateWithFallback(
      'branded',
      { type: 'Organization', organizationId: organization.id },
      variables,
    );
    expect(rendered.mjml).toContain('from the platform');
    expect(rendered.issues).toEqual([]);
  });

  it('the platform fallback also covers a platform template embedding a broken organization-overridden component', async () => {
    await createEmailComponent({
      slug: 'shared-banner',
      mjml: '<mj-text>Default banner</mj-text>',
      ownerModel: 'default',
    });
    await createEmailComponent({
      slug: 'shared-banner',
      mjml: '<mj-text>{{data.brokenOrgBanner}}</mj-text>',
      ownerModel: 'Organization',
      organizationId: organization.id,
    });
    await createEmailTemplate({
      slug: 'platform-with-banner',
      name: 'platform-with-banner',
      subject: 'Hello {{recipient.name}}',
      kind: 'system',
      componentSlugs: ['shared-banner'],
      mjml: mjml('{{#component:shared-banner}}{{/component:shared-banner}}'),
      ownerModel: 'default',
    });

    const rendered = await renderEmailTemplateWithFallback(
      'platform-with-banner',
      { type: 'Organization', organizationId: organization.id },
      variables,
    );
    expect(rendered.mjml).toContain('Default banner');
    expect(rendered.issues).toEqual([]);
  });

  it('the platform tier has nowhere to fall back to, so its own issue refuses the send', async () => {
    await expect(
      renderEmailTemplateWithFallback('holey', platform, variables),
    ).rejects.toBeInstanceOf(EmailRenderError);
  });

  it('fail is an opt-in: a branded template that would rather wait refuses instead of unbranding', async () => {
    await expect(
      renderEmailTemplateWithFallback(
        'branded',
        { type: 'Organization', organizationId: organization.id },
        variables,
        undefined,
        {
          onIssue: 'fail',
        },
      ),
    ).rejects.toBeInstanceOf(EmailRenderError);
  });

  it('degrade sends the body with the token empty and records the typed issue', async () => {
    const rendered = await renderEmailTemplateWithFallback(
      'holey',
      platform,
      variables,
      undefined,
      {
        onIssue: 'degrade',
      },
    );
    expect(rendered.mjml).toContain('Hi Ada ');
    expect(rendered.mjml).not.toContain('{{');
    expect(rendered.issues).toEqual([
      { kind: 'token', path: 'data.missing', detail: '{{data.missing}} resolved to nothing' },
    ]);
  });

  it('a subject issue is fatal even under degrade', async () => {
    await expect(
      renderEmailTemplateWithFallback('bad-subject', platform, variables, undefined, {
        onIssue: 'degrade',
      }),
    ).rejects.toThrow(/subject/);
  });

  it("a substitute renders instead when the primary would fail, with the primary's variables", async () => {
    const rendered = await renderEmailTemplateWithFallback(
      'holey',
      platform,
      variables,
      undefined,
      {
        onIssue: 'fail',
        substitute: 'clean',
      },
    );
    expect(rendered.slug).toBe('clean');
    expect(rendered.mjml).toContain('Hi Ada');
    expect(rendered.issues).toEqual([]);
  });

  it('a substitute also covers a primary that cannot be composed at all', async () => {
    const rendered = await renderEmailTemplateWithFallback(
      'never-saved',
      platform,
      variables,
      undefined,
      {
        onIssue: 'fail',
        substitute: 'clean',
      },
    );
    expect(rendered.slug).toBe('clean');
  });

  it('a substitute that renders with issues fails the send rather than degrading silently', async () => {
    await expect(
      renderEmailTemplateWithFallback('never-saved', platform, variables, undefined, {
        onIssue: 'fail',
        substitute: 'holey',
      }),
    ).rejects.toBeInstanceOf(EmailRenderError);
  });

  it('refreshes an unmarked template after a component is soft-deleted and preserves substitution', async () => {
    const { entity: component } = await createEmailComponent({ slug: 'removed-child' });
    const { entity: template } = await createEmailTemplate({
      componentSlugs: ['removed-child'],
      mjml: mjml('{{#component:removed-child}}{{/component:removed-child}}'),
      subject: 'Hello',
    });
    const expected = await renderEmailTemplateWithFallback('clean', platform, variables);
    await db.emailComponent.update({
      where: { id: component.id },
      data: { deletedAt: new Date() },
    });
    const before = await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } });
    expect(before.missingComponentSlugs).toEqual([]);
    const rendered = await renderEmailTemplateWithFallback(
      template.slug,
      platform,
      variables,
      undefined,
      {
        onIssue: 'fail',
        substitute: 'clean',
      },
    );
    expect(rendered).toEqual(expected);
    const stored = await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } });
    expect(stored.missingComponentSlugs).toEqual(['removed-child']);
    expect(stored.updatedAt).toEqual(before.updatedAt);
  });

  it('refreshes an unmarked template while preserving the failed send outcome', async () => {
    const { entity: component } = await createEmailComponent({ slug: 'removed-fatal-child' });
    const { entity: template } = await createEmailTemplate({
      componentSlugs: ['removed-fatal-child'],
      mjml: mjml('{{#component:removed-fatal-child}}{{/component:removed-fatal-child}}'),
      subject: 'Hello',
    });
    await db.emailComponent.update({
      where: { id: component.id },
      data: { deletedAt: new Date() },
    });
    await expect(
      renderEmailTemplateWithFallback(template.slug, platform, variables, undefined, {
        onIssue: 'fail',
      }),
    ).rejects.toMatchObject({
      type: 'render_failed',
      path: ['Component not found: removed-fatal-child'],
    });
    expect(
      (await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } }))
        .missingComponentSlugs,
    ).toEqual(['removed-fatal-child']);
    await expect(
      renderEmailTemplateWithFallback(template.slug, platform, variables, undefined, {
        onIssue: 'fail',
      }),
    ).rejects.toMatchObject({
      type: 'render_failed',
      path: ['Component not found: removed-fatal-child'],
    });
  });

  it('skips recomputation for an already marked template and preserves its value and timestamp', async () => {
    const { entity: template } = await createEmailTemplate({
      mjml: mjml(
        '{{#component:already-missing}}{{/component:already-missing}}{{#component:previously-missing}}{{/component:previously-missing}}',
      ),
      componentSlugs: ['already-missing', 'previously-missing'],
      subject: 'Hello',
    });
    await createEmailComponent({ slug: 'previously-missing' });
    const marked = await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } });
    expect(marked.missingComponentSlugs).toEqual(['already-missing', 'previously-missing']);
    const rendered = await renderEmailTemplateWithFallback(
      template.slug,
      platform,
      variables,
      undefined,
      {
        onIssue: 'fail',
        substitute: 'clean',
      },
    );
    expect(rendered.slug).toBe('clean');
    const stored = await db.emailTemplate.findUniqueOrThrow({ where: { id: template.id } });
    expect(stored.missingComponentSlugs).toEqual(['already-missing', 'previously-missing']);
    expect(stored.updatedAt).toEqual(marked.updatedAt);
  });
});

describe("renderEmailTemplateWithFallback — rules evaluate through the owner's lens", () => {
  let organization: Organization;
  let other: Organization;
  let myTag: { id: string };
  let theirTag: { id: string };
  let segment: { id: string };
  let goneTag: { id: string };

  const taggedBlock = (tagId: string) =>
    `{{#if rule=${JSON.stringify({
      field: 'recipient.tagAttachments',
      arrayOperator: 'any',
      condition: { field: 'tag.id', operator: 'equals', value: tagId },
    })}}}VIP{{else}}BASE{{/if}}`;

  const inSegmentBlock = (segmentId: string) =>
    `{{#if rule=${JSON.stringify({
      field: 'recipient.customerRelationshipsAsCustomer',
      arrayOperator: 'any',
      condition: {
        field: 'segmentMembers',
        arrayOperator: 'any',
        condition: { field: 'segment.id', operator: 'equals', value: segmentId },
      },
    })}}}IN{{else}}OUT{{/if}}`;

  const sender = () => ({ type: 'Organization', organizationId: organization.id }) as const;

  const recipientWith = (tag: { id: string; ownerModel: string; organizationId: string | null }) =>
    given({
      recipient: {
        id: 'u1',
        name: 'Ada',
        email: 'ada@example.com',
        tagAttachments: [{ deletedAt: null, tag: { ...tag, name: 't' } }],
        customerRelationshipsAsCustomer: [],
      },
      data: {},
    });

  beforeEach(async () => {
    organization = (await createOrganization()).entity;
    other = (await createOrganization()).entity;
    myTag = (
      await createTag(
        { ownerModel: 'Organization' },
        {
          organization,
          tagCategory: (
            await createTagCategory({ ownerModel: 'Organization' }, { organization })
          ).entity,
        },
      )
    ).entity;
    theirTag = (
      await createTag(
        { ownerModel: 'Organization' },
        {
          organization: other,
          tagCategory: (
            await createTagCategory({ ownerModel: 'Organization' }, { organization: other })
          ).entity,
        },
      )
    ).entity;
    goneTag = (
      await createTag(
        { ownerModel: 'Organization' },
        {
          organization,
          tagCategory: (
            await createTagCategory({ ownerModel: 'Organization' }, { organization })
          ).entity,
        },
      )
    ).entity;
    segment = (
      await createSegment(
        {
          ownerModel: 'Organization',
          type: 'dynamic',
          conditions: {
            field: 'customerUser.tagAttachments',
            arrayOperator: 'any',
            condition: { field: 'tag.id', operator: 'equals', value: goneTag.id },
          },
        },
        { organization },
      )
    ).entity;
    await save('scoped-tag', 'PLATFORM');
    await save('scoped-segment', 'PLATFORM');
    await saveForOrganization(organization.id, 'scoped-tag', taggedBlock(myTag.id));
    await saveForOrganization(organization.id, 'scoped-segment', inSegmentBlock(segment.id));
    await db.tag.update({ where: { id: goneTag.id }, data: { deletedAt: new Date() } });
  });

  it("a tag the owner can see matches; the same rule over another owner's tag does not", async () => {
    const own = await renderEmailTemplateWithFallback(
      'scoped-tag',
      sender(),
      recipientWith({ id: myTag.id, ownerModel: 'Organization', organizationId: organization.id }),
    );
    expect(own.mjml).toContain('VIP');
    const foreign = await renderEmailTemplateWithFallback(
      'scoped-tag',
      sender(),
      recipientWith({ id: theirTag.id, ownerModel: 'Organization', organizationId: other.id }),
    );
    expect(foreign.mjml).toContain('BASE');
    expect(foreign.issues).toEqual([]);
  });

  it('a segment whose own rule is degraded leaves the existing-target set, so the branch degrades', async () => {
    const rendered = await renderEmailTemplateWithFallback(
      'scoped-segment',
      sender(),
      recipientWith({ id: myTag.id, ownerModel: 'Organization', organizationId: organization.id }),
      undefined,
      { onIssue: 'degrade' },
    );
    expect(rendered.mjml).toContain('OUT');
    expect(rendered.issues.map((issue) => issue.detail)).toEqual([
      `rule names a Segment that no longer resolves: ${segment.id}`,
    ]);
  });
});
