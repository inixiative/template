import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import type { User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createEmailTemplate,
  createOrganization,
  createTag,
  createTagCategory,
  createUser,
} from '@template/db/test';
import { adminEmailTemplateRouter } from '#/modules/emailTemplate';
import { emailTemplatePreview } from '#/modules/emailTemplate/services/emailTemplatePreview';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';
import { createTestApp } from '#tests/createTestApp';
import { parseSuccessBody, post } from '#tests/utils/request';

const COMPLETE = [
  '<mjml><mj-head><mj-preview>Your week at a glance</mj-preview></mj-head><mj-body><mj-section><mj-column>',
  '<mj-image src="https://cdn.example/logo.png" alt="Acme" />',
  '<mj-text>Hello {{recipient.name}}</mj-text>',
  '<mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text>',
  '</mj-column></mj-section></mj-body></mjml>',
].join('');

const SLOPPY = [
  '<mjml><mj-body><mj-section><mj-column>',
  '<mj-image src="https://cdn.example/hero.png" />',
  '<mj-text>ACT NOW {{recipient.nickname_that_does_not_exist}} — this is your last chance!!!</mj-text>',
  '</mj-column></mj-section></mj-body></mjml>',
].join('');

type Body = {
  findings: { code: string; location?: string; message: string; severity: 'error' | 'warning' }[];
  summary: { errors: number; warnings: number };
};

describe('emailTemplatePreview', () => {
  it('applies stored recipient picks to defaults and overrides alike', async () => {
    const draft = { slug: 'sample-picks', locale: 'en', subject: 'Hello', mjml: COMPLETE };
    await createEmailTemplate({
      ...draft,
      ownerModel: 'default',
      lens: { recipient: { picks: ['email'] } },
    });
    const preview = await emailTemplatePreview(draft);
    expect(preview.sampleDefaults.recipient).toEqual({ email: 'recipient@example.com' });
    await expect(
      emailTemplatePreview({
        ...draft,
        sampleData: { recipient: { name: 'Hidden' } },
      }),
    ).rejects.toThrow('Sample data must match');
  });

  it('accepts typed relation rows with permitted enum values', async () => {
    const preview = await emailTemplatePreview({
      locale: 'en',
      subject: 'Memberships',
      mjml: COMPLETE.replace(
        'Hello {{recipient.name}}',
        '{{#each recipient.organizationUsers as=member}}[{{member.role}}]{{/each}}',
      ),
      sampleData: { recipient: { organizationUsers: [{ role: 'admin' }, { role: 'viewer' }] } },
    });
    expect(preview.html).toContain('[admin][viewer]');
  });

  it('binds a synthetic role to the preview space and rejects another space', async () => {
    const draft = {
      ownerModel: 'Space' as const,
      organizationId: 'org',
      spaceId: 'studio',
      locale: 'en',
      mjml: COMPLETE.replace(
        'Hello {{recipient.name}}',
        '{{#each recipient.spaceUsers as=member}}[{{member.role}}]{{/each}}',
      ),
    };
    const preview = await emailTemplatePreview({
      ...draft,
      sampleData: { recipient: { spaceUsers: [{ role: 'admin' }] } },
    });
    expect(preview.html).toContain('[admin]');
    await expect(
      emailTemplatePreview({
        ...draft,
        sampleData: { recipient: { spaceUsers: [{ role: 'admin', space: { id: 'elsewhere' } }] } },
      }),
    ).rejects.toThrow('Sample data must match');
  });

  it('always uses the canonical sample for save preflight', async () => {
    const draft = {
      locale: 'en',
      subject: 'Hello',
      mjml: COMPLETE,
      sampleData: { recipient: { name: 42 } },
    };
    await expect(assertEmailTemplatePreflightPasses(draft)).resolves.toBeUndefined();
  });

  it('locates an empty image source', async () => {
    const image = '<mj-image alt="Logo" src=" " />';
    const mjml = COMPLETE.replace(/<mj-image[^>]*>/, image);
    const result = await emailTemplatePreview({ mjml, subject: 'Digest', locale: 'en' });
    const from = mjml.indexOf(image);
    expect(result.findings).toMatchObject([
      {
        code: 'image.src.missing',
        severity: 'error',
        ranges: [{ from, to: from + image.length }],
      },
    ]);
  });

  it('names affected templates at this owner once, without committing a component', async () => {
    const slug = 'digest';
    const reference = '{{#component:banner}}{{/component:banner}}';
    const dependent = {
      locale: 'en',
      subject: 'Digest',
      mjml: COMPLETE.replace('<mj-text>Hello {{recipient.name}}</mj-text>', reference),
      componentSlugs: ['banner'],
    };
    await createEmailTemplate({ ...dependent, slug, ownerModel: 'default' });
    const { entity: organization } = await createOrganization();
    await createEmailTemplate(
      { ...dependent, slug: 'private-digest', ownerModel: 'Organization' },
      { organization },
    );
    const result = await emailTemplatePreview({
      subject: 'Invitation',
      locale: 'en',
      mjml: COMPLETE.replace(
        '<mj-text>Hello {{recipient.name}}</mj-text>',
        '{{#component:banner}}<mj-text>{{data.invalid}}</mj-text>{{/component:banner}}',
      ),
    });
    const failures = result.findings.filter(
      (finding) => finding.code === 'component.dependent.invalid',
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({ severity: 'error', location: slug });
    expect(failures[0]?.message).toContain(slug);
  });

  it('a sloppy draft without a slug reports unresolved tokens as warnings', async () => {
    const result = await emailTemplatePreview({ mjml: SLOPPY, locale: 'en' });

    expect(result.findings.map((finding) => finding.code)).toEqual([
      'subject.missing',
      'previewText.missing',
      'unsubscribe.missing',
      'image.alt.missing',
      'token.unresolved',
      'spam.trigger',
      'spam.trigger',
    ]);
    expect(result.findings.find((finding) => finding.code === 'token.unresolved')?.location).toBe(
      'recipient.nickname_that_does_not_exist',
    );
    expect(result.findings.find((finding) => finding.code === 'token.unresolved')?.severity).toBe(
      'warning',
    );
    expect(result.findings.find((finding) => finding.code === 'image.alt.missing')?.location).toBe(
      'https://cdn.example/hero.png',
    );
    expect(result.summary).toEqual({ errors: 1, warnings: 6 });
  });

  it('resolves a data path against the lens of the slug it is given', async () => {
    await createEmailTemplate({
      slug: 'inquiry-invite-organization-user',
      ownerModel: 'default',
      locale: 'en',
      lens: { data: { picks: ['content'] } },
    });

    const result = await emailTemplatePreview({
      mjml: COMPLETE.replace(
        'Hello {{recipient.name}}',
        'About {{data.content}} / {{data.notAColumn}}',
      ),
      subject: 'Your weekly digest',
      slug: 'inquiry-invite-organization-user',
      locale: 'en',
    });

    expect(result.findings.map((finding) => [finding.code, finding.location])).toEqual([
      ['token.unresolved', 'data.notAColumn'],
    ]);
    expect(result.summary).toEqual({ errors: 1, warnings: 0 });
  });
});

describe('POST /api/admin/emailTemplate/preview', () => {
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

  it('returns the findings for the draft in the response envelope', async () => {
    const { data } = await parseSuccessBody<Body>(
      await fetch(post('/api/admin/emailTemplate/preview', { mjml: SLOPPY, subject: 'Digest' })),
    );

    expect(data.summary.errors).toBe(0);
    expect(data.findings.find((finding) => finding.code === 'token.unresolved')?.severity).toBe(
      'warning',
    );
  });

  it('rejects a body without mjml', async () => {
    const res = await fetch(post('/api/admin/emailTemplate/preview', { subject: 'Digest' }));

    expect(res.status).toBe(422);
  });
});

describe("emailTemplatePreview — rules are judged through the owner's lens", () => {
  const taggedDraft = (tagId: string) =>
    COMPLETE.replace(
      'Hello {{recipient.name}}',
      `{{#if rule=${JSON.stringify({
        field: 'recipient.tagAttachments',
        arrayOperator: 'any',
        condition: { field: 'tag.id', operator: 'equals', value: tagId },
      })}}}VIP{{else}}BASE{{/if}}`,
    );

  it('a membership rule over a tag the owner can see is a clean preflight, with a lens-shaped sample recipient', async () => {
    const { entity: tag } = await createTag();
    const result = await emailTemplatePreview({
      mjml: taggedDraft(tag.id),
      subject: 'Digest',
      locale: 'en',
    });
    expect(result.findings).toEqual([]);
  });

  it("a tag outside the owner's view is reported as a rule the draft cannot evaluate", async () => {
    const { entity: theirs } = await createOrganization();
    const { entity: mine } = await createOrganization();
    const { entity: theirTag } = await createTag(
      { ownerModel: 'Organization' },
      {
        organization: theirs,
        tagCategory: (
          await createTagCategory({ ownerModel: 'Organization' }, { organization: theirs })
        ).entity,
      },
    );
    const result = await emailTemplatePreview({
      mjml: taggedDraft(theirTag.id),
      subject: 'Digest',
      locale: 'en',
      ownerModel: 'Organization',
      organizationId: mine.id,
    });
    expect(
      result.findings
        .filter((finding) => finding.code === 'render.warning')
        .map((finding) => finding.message),
    ).toEqual([`rule names a Tag that no longer resolves: ${theirTag.id}`]);
  });
});
