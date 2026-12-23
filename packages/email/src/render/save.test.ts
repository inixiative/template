import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { lensFor } from '@template/db/lens';
import {
  cleanupTouchedTables,
  createEmailComponent,
  createEmailTemplate,
  createOrganization,
  createSpace,
  createUser,
} from '@template/db/test';
import { ConditionValidationError } from '@template/email/errors/ConditionValidationError';
import { DependentTemplateError } from '@template/email/errors/DependentTemplateError';
import { EmailKindValidationError } from '@template/email/errors/EmailKindValidationError';
import { MjmlValidationError } from '@template/email/errors/MjmlValidationError';
import { TokenValidationError } from '@template/email/errors/TokenValidationError';
import { saveEmailTemplate } from '@template/email/render/save';
import { tokenGuardedByPresenceCheck } from '@template/email/render/tokenGuardedByPresenceCheck';
import { emailLens } from '@template/email/rules/emailLens';

const mjml = (content: string) =>
  `<mjml><mj-body><mj-section><mj-column>${content}</mj-column></mj-section></mj-body></mjml>`;

const tenantMjml = (content: string) =>
  mjml(`${content}<mj-text>{{system.unsubscribeUrl}}</mj-text>`);

describe('saveEmailTemplate', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  beforeEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('saves template with no components', async () => {
    const result = await saveEmailTemplate({
      slug: 'simple',
      name: 'Simple Template',
      subject: 'Hello',
      kind: 'system',
      mjml: mjml('<mj-text>Hello</mj-text>'),
      ownerModel: 'default',
    });

    expect(result.template.slug).toBe('simple');
    expect(result.template.componentSlugs).toEqual([]);
    expect(result.components).toEqual([]);
  });

  it('delete, re-create, delete, re-create keeps one template row and one id throughout', async () => {
    const bodyAt = (version: string) =>
      mjml(
        `<mj-text>template ${version}</mj-text>{{#component:badge}}<mj-text>${version}</mj-text>{{/component:badge}}`,
      );
    const input = {
      slug: 'cycled',
      name: 'Cycled',
      subject: 'Hello',
      kind: 'system' as const,
      mjml: bodyAt('v1'),
      ownerModel: 'default' as const,
    };
    const rowsFor = () =>
      db.withDeleted(async () => ({
        templates: await db.emailTemplate.findMany({ where: { slug: 'cycled' } }),
        components: await db.emailComponent.findMany({ where: { slug: 'badge' } }),
      }));
    const softDelete = async (templateId: string, componentId: string) => {
      const deletedAt = new Date();
      await db.emailTemplate.update({ where: { id: templateId }, data: { deletedAt } });
      await db.emailComponent.update({ where: { id: componentId }, data: { deletedAt } });
    };

    const first = await saveEmailTemplate(input);
    const templateId = first.template.id;
    const componentId = first.components[0].id;

    for (const version of ['v2', 'v3']) {
      await softDelete(templateId, componentId);
      const deleted = await rowsFor();
      expect(deleted.templates.map((t) => [t.id, t.deletedAt !== null])).toEqual([
        [templateId, true],
      ]);
      expect(deleted.components.map((c) => [c.id, c.deletedAt !== null])).toEqual([
        [componentId, true],
      ]);

      const saved = await saveEmailTemplate({ ...input, mjml: bodyAt(version) });
      expect(saved.template.id).toBe(templateId);
      expect(saved.template.mjml).toContain(`template ${version}`);
      expect(saved.components.map((c) => c.id)).toEqual([componentId]);

      const revived = await rowsFor();
      expect(revived.templates.map((t) => [t.id, t.deletedAt])).toEqual([[templateId, null]]);
      expect(revived.components.map((c) => [c.id, c.deletedAt, c.mjml])).toEqual([
        [componentId, null, `<mj-text>${version}</mj-text>`],
      ]);
    }
  });

  it('the natural-key unique covers tombstones, so a key can never hold a second row', async () => {
    const { entity: tombstone } = await createEmailTemplate({
      slug: 'one-row',
      ownerModel: 'default',
      deletedAt: new Date(),
    });

    await expect(
      createEmailTemplate({ slug: 'one-row', ownerModel: 'default', deletedAt: new Date() }),
    ).rejects.toThrow();
    await expect(createEmailTemplate({ slug: 'one-row', ownerModel: 'default' })).rejects.toThrow();

    const rows = await db.withDeleted(() =>
      db.emailTemplate.findMany({ where: { slug: 'one-row' } }),
    );
    expect(rows.map((row) => row.id)).toEqual([tombstone.id]);
  });

  it('a soft-deleted parent-tier component is never inherited', async () => {
    const { entity: org } = await createOrganization();
    const parent = await createEmailComponent({
      slug: 'shared',
      mjml: '<mj-text>Shared</mj-text>',
      ownerModel: 'default',
    });
    await db.emailComponent.update({
      where: { id: parent.entity.id },
      data: { deletedAt: new Date() },
    });

    const result = await saveEmailTemplate({
      slug: 'org-uses-shared',
      name: 'Org Uses Shared',
      subject: 'Hello',
      kind: 'activity',
      mjml: tenantMjml('{{#component:shared}}<mj-text>Shared</mj-text>{{/component:shared}}'),
      ownerModel: 'Organization',
      organizationId: org.id,
    });

    expect(result.components.map((c) => [c.slug, c.ownerModel])).toEqual([
      ['shared', 'Organization'],
    ]);
  });

  it("a User-owned save lands on that user's row, never on another user's same-slug row", async () => {
    const { entity: alice } = await createUser();
    const { entity: bob } = await createUser();
    const input = {
      slug: 'mine',
      name: 'Mine',
      subject: 'Hi',
      kind: 'activity' as const,
      ownerModel: 'User' as const,
    };

    const first = await saveEmailTemplate({
      ...input,
      userId: alice.id,
      mjml: tenantMjml('<mj-text>alice</mj-text>'),
    });
    const second = await saveEmailTemplate({
      ...input,
      userId: bob.id,
      mjml: tenantMjml('<mj-text>bob</mj-text>'),
    });

    expect(second.template.id).not.toBe(first.template.id);
    expect(first.template.userId).toBe(alice.id);
    expect(second.template.userId).toBe(bob.id);
  });

  it('derives a component row expectations from its body at save', async () => {
    const result = await saveEmailTemplate(
      {
        slug: 'expects',
        name: 'Expects',
        subject: 'Hello',
        kind: 'system',
        mjml: mjml(
          `{{#component:greeting}}<mj-text>Hi ${tokenGuardedByPresenceCheck('recipient.name', 'there')}, {{#if rule={"field":"sender.name","operator":"notEmpty"}}}from {{sender.name}}{{/if}}</mj-text>{{/component:greeting}}`,
        ),
        ownerModel: 'default',
      },
      { lens: emailLens({ sender: lensFor('Organization') }) },
    );

    expect(result.components).toHaveLength(1);
    expect(result.components[0]?.expectations).toEqual(['recipient.name', 'sender.name']);
  });

  it('rejects a non-system template with no unsubscribe link', async () => {
    await expect(
      saveEmailTemplate({
        slug: 'promo-nolink',
        name: 'Promo',
        subject: 'News',
        kind: 'marketing',
        mjml: mjml('<mj-text>News</mj-text>'),
        ownerModel: 'default',
      }),
    ).rejects.toThrow(/unsubscribe/i);
  });

  it('accepts a non-system template with an unconditional unsubscribe link', async () => {
    const result = await saveEmailTemplate({
      slug: 'promo-link',
      name: 'Promo',
      subject: 'News',
      kind: 'marketing',
      mjml: mjml('<mj-text>News</mj-text><mj-text>{{system.unsubscribeUrl}}</mj-text>'),
      ownerModel: 'default',
    });
    expect(result.template.slug).toBe('promo-link');
  });

  it('rejects a non-system template whose only unsubscribe link is inside a conditional', async () => {
    const rule = '{"field":"recipient.email","operator":"equals","value":"admin@example.com"}';
    await expect(
      saveEmailTemplate({
        slug: 'promo-condlink',
        name: 'Promo',
        subject: 'News',
        kind: 'marketing',
        mjml: mjml(
          `<mj-text>News</mj-text>{{#if rule=${rule}}}<mj-text>{{system.unsubscribeUrl}}</mj-text>{{/if}}`,
        ),
        ownerModel: 'default',
      }),
    ).rejects.toThrow(/unconditional/i);
  });

  it('writes a component from an inlined body and leaves a bare ref on the template', async () => {
    const result = await saveEmailTemplate({
      slug: 'with-header',
      name: 'With Header',
      subject: 'Hello',
      kind: 'system',
      mjml: mjml(
        '{{#component:header}}<mj-text>Header</mj-text>{{/component:header}}<mj-text>Body</mj-text>',
      ),
      ownerModel: 'default',
    });

    expect(result.template.slug).toBe('with-header');
    expect(result.template.componentSlugs).toEqual(['header']);
    expect(result.components.length).toBe(1);
    expect(result.components[0].slug).toBe('header');
    expect(result.components[0].mjml).toBe('<mj-text>Header</mj-text>');
  });

  it('rejects a component whose body is a full MJML document, not a fragment', async () => {
    await expect(
      saveEmailTemplate({
        slug: 'doc-component',
        name: 'Doc Component',
        subject: 'Hello',
        kind: 'system',
        mjml: mjml(
          '{{#component:whole}}<mjml><mj-body><mj-text>Nope</mj-text></mj-body></mjml>{{/component:whole}}',
        ),
        ownerModel: 'default',
      }),
    ).rejects.toThrow(MjmlValidationError);
  });

  it('rejects a component whose body is not valid MJML in any fragment context', async () => {
    await expect(
      saveEmailTemplate({
        slug: 'bad-frag',
        name: 'Bad Fragment',
        subject: 'Hello',
        kind: 'system',
        mjml: mjml(
          '{{#component:broken}}<mj-not-a-real-tag>x</mj-not-a-real-tag>{{/component:broken}}',
        ),
        ownerModel: 'default',
      }),
    ).rejects.toThrow();
  });

  it('collapses repeated identical inline bodies to one component', async () => {
    const result = await saveEmailTemplate({
      slug: 'dup-header',
      name: 'Dup Header',
      subject: 'Hello',
      kind: 'system',
      mjml: mjml(
        '{{#component:header}}<mj-text>Same</mj-text>{{/component:header}}{{#component:header}}<mj-text>Same</mj-text>{{/component:header}}',
      ),
      ownerModel: 'default',
    });

    expect(result.components.length).toBe(1);
    expect(result.template.componentSlugs).toEqual(['header']);
  });

  it('unchanged inline body inherits from default — no shadow written at the org tier', async () => {
    const { entity: org } = await createOrganization();

    await createEmailComponent({
      slug: 'shared',
      mjml: '<mj-text>Default Content</mj-text>',
      ownerModel: 'default',
    });

    const result = await saveEmailTemplate({
      slug: 'org-template',
      name: 'Org Template',
      subject: 'Hello',
      kind: 'activity',
      mjml: tenantMjml(
        '{{#component:shared}}<mj-text>Default Content</mj-text>{{/component:shared}}',
      ),
      ownerModel: 'Organization',
      organizationId: org.id,
    });

    expect(result.components).toEqual([]);
    expect(result.template.componentSlugs).toEqual(['shared']);
  });

  it('a divergent inline body shadows the default at the org tier (same slug)', async () => {
    const { entity: org } = await createOrganization();

    await createEmailComponent({
      slug: 'shared',
      mjml: '<mj-text>Default Content</mj-text>',
      ownerModel: 'default',
    });

    const result = await saveEmailTemplate({
      slug: 'org-shadow',
      name: 'Org Shadow',
      subject: 'Hello',
      kind: 'activity',
      mjml: tenantMjml('{{#component:shared}}<mj-text>Org Content</mj-text>{{/component:shared}}'),
      ownerModel: 'Organization',
      organizationId: org.id,
    });

    expect(result.components.length).toBe(1);
    expect(result.components[0].slug).toBe('shared');
    expect(result.components[0].ownerModel).toBe('Organization');
    expect(result.components[0].mjml).toBe('<mj-text>Org Content</mj-text>');
  });

  it('handles nested components — a ref inside a component body is owned by that component', async () => {
    const result = await saveEmailTemplate({
      slug: 'nested',
      name: 'Nested',
      subject: 'Hello',
      kind: 'system',
      mjml: mjml(
        '{{#component:outer}}<mj-text>Outer {{#component:inner}}<mj-text>Inner</mj-text>{{/component:inner}}</mj-text>{{/component:outer}}',
      ),
      ownerModel: 'default',
    });

    expect(result.components.length).toBe(2);
    const outer = result.components.find((c) => c.slug === 'outer');
    expect(outer?.componentSlugs).toEqual(['inner']);
  });

  it('an admin template inherits an unchanged default component instead of copying it', async () => {
    await createEmailComponent({
      slug: 'footer',
      mjml: '<mj-text>Default Footer</mj-text>',
      ownerModel: 'default',
    });

    const result = await saveEmailTemplate({
      slug: 'admin-uses-default',
      name: 'Admin Uses Default',
      subject: 'Hello',
      kind: 'system',
      mjml: mjml('{{#component:footer}}<mj-text>Default Footer</mj-text>{{/component:footer}}'),
      ownerModel: 'admin',
    });

    expect(result.template.ownerModel).toBe('admin');
    expect(result.components).toEqual([]);
    expect(result.template.componentSlugs).toEqual(['footer']);
  });

  it('an admin template that changes a default component writes its own admin copy', async () => {
    await createEmailComponent({
      slug: 'footer',
      mjml: '<mj-text>Default Footer</mj-text>',
      ownerModel: 'default',
    });

    const result = await saveEmailTemplate({
      slug: 'admin-own-footer',
      name: 'Admin Own Footer',
      subject: 'Hello',
      kind: 'system',
      mjml: mjml(
        '{{#component:footer}}<mj-text>UserEvidence Footer</mj-text>{{/component:footer}}',
      ),
      ownerModel: 'admin',
    });

    expect(result.components.map((c) => [c.slug, c.ownerModel])).toEqual([['footer', 'admin']]);
    const defaultFooter = await db.emailComponent.findFirst({
      where: { slug: 'footer', ownerModel: 'default' },
    });
    expect(defaultFooter?.mjml).toBe('<mj-text>Default Footer</mj-text>');
  });

  it('a component outside the tier cascade is written at the current tier', async () => {
    // inheritToSpaces=false means the org component is NOT in the space's cascade, so the inlined
    // body has no baseline to match → it is written at the Space tier.
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({ organizationId: org.id });

    await createEmailComponent({
      slug: 'org-private',
      mjml: '<mj-text>Org Private</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: false,
    });

    const result = await saveEmailTemplate({
      slug: 'space-no-inherit',
      name: 'Space No Inherit',
      subject: 'Hello',
      kind: 'activity',
      mjml: tenantMjml(
        '{{#component:org-private}}<mj-text>Org Private</mj-text>{{/component:org-private}}',
      ),
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });

    expect(result.components.length).toBe(1);
    expect(result.components[0].slug).toBe('org-private');
    expect(result.components[0].ownerModel).toBe('Space');
  });

  it('unchanged inline body inherits an org component through inheritToSpaces (no space write)', async () => {
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({ organizationId: org.id });

    await createEmailComponent({
      slug: 'org-shared',
      mjml: '<mj-text>Org Shared</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });

    const result = await saveEmailTemplate({
      slug: 'space-uses-org',
      name: 'Space Uses Org',
      subject: 'Hello',
      kind: 'activity',
      mjml: tenantMjml(
        '{{#component:org-shared}}<mj-text>Org Shared</mj-text>{{/component:org-shared}}',
      ),
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });

    expect(result.components).toEqual([]);
    expect(result.template.componentSlugs).toEqual(['org-shared']);
  });

  it('throws EmailKindValidationError when a non-platform owner starts a system email', async () => {
    const { entity: org } = await createOrganization();
    await expect(
      saveEmailTemplate({
        slug: 'org-system-attempt',
        name: 'Org System Attempt',
        subject: 'Hello',
        kind: 'system',
        mjml: mjml('<mj-text>Hello</mj-text>'),
        ownerModel: 'Organization',
        organizationId: org.id,
      }),
    ).rejects.toBeInstanceOf(EmailKindValidationError);
  });

  it('MjmlValidationError contains issues array', async () => {
    try {
      await saveEmailTemplate({
        slug: 'invalid2',
        name: 'Invalid2',
        subject: 'Hello',
        kind: 'system',
        mjml: '<mjml><mj-body><mj-unknown>Bad</mj-unknown></mj-body></mjml>',
        ownerModel: 'default',
      });
      expect(true).toBe(false); // Should not reach here
    } catch (err) {
      expect(err).toBeInstanceOf(MjmlValidationError);
      expect((err as MjmlValidationError).issues.length).toBeGreaterThan(0);
    }
  });
});

describe('saveEmailTemplate — the lens decides at save', () => {
  const lens = emailLens({ sender: lensFor('Organization') });
  const strict = emailLens();

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  beforeEach(async () => {
    await cleanupTouchedTables(db);
  });

  const input = (slug: string, content: string, subject = 'Hi {{recipient.email}}') => ({
    slug,
    name: slug,
    subject,
    kind: 'system' as const,
    mjml: mjml(content),
    ownerModel: 'default' as const,
  });

  it('refuses a token the lens does not provide, and an optional path without a guard', async () => {
    await expect(
      saveEmailTemplate(input('t', '<mj-text>{{recipient.nickname}}</mj-text>'), { lens }),
    ).rejects.toBeInstanceOf(TokenValidationError);
    await expect(
      saveEmailTemplate(
        input('t', '<mj-text>{{recipient.email}}</mj-text>', 'Code {{data.code}}'),
        { lens },
      ),
    ).rejects.toThrow(/may be empty/);
    const ok = await saveEmailTemplate(
      input(
        't',
        `<mj-text>{{recipient.email}} ${tokenGuardedByPresenceCheck('data.code', 'none')}</mj-text>`,
      ),
      { lens },
    );
    expect(ok.template.slug).toBe('t');
  });

  it('a component is judged through the template that embeds it', async () => {
    await expect(
      saveEmailTemplate(
        input(
          't',
          '{{#component:greeting}}<mj-text>{{sender.nickname}}</mj-text>{{/component:greeting}}',
        ),
        {
          lens,
        },
      ),
    ).rejects.toBeInstanceOf(TokenValidationError);
  });

  it('a component save that would break a same-owner template embedding it is refused', async () => {
    const lensFor = async (slug: string) => (slug === 'strict' ? strict : lens);
    await saveEmailTemplate(
      input(
        'strict',
        '{{#component:greeting}}<mj-text>{{recipient.email}}</mj-text>{{/component:greeting}}',
      ),
      {
        lens: strict,
        lensFor,
      },
    );

    await expect(
      saveEmailTemplate(
        input(
          'loose',
          '{{#component:greeting}}<mj-text>{{sender.name}}</mj-text>{{/component:greeting}}',
        ),
        {
          lens,
          lensFor,
        },
      ),
    ).rejects.toBeInstanceOf(DependentTemplateError);

    const untouched = await db.emailComponent.findFirst({ where: { slug: 'greeting' } });
    expect(untouched?.mjml).toContain('recipient.email');
  });

  const probe = JSON.stringify({
    field: 'recipient.organizationUsers',
    arrayOperator: 'any',
    condition: { field: 'organization.name', operator: 'equals', value: 'Theirs' },
  });

  it("a cascade-resolved component's rules are judged against the embedding template's lens", async () => {
    await expect(
      saveEmailTemplate(
        input(
          'carrier',
          `{{#component:probe}}{{#each data.items as=i}}{{#if rule=${probe}}}LEAK{{/if}}{{/each}}{{/component:probe}}`,
        ),
      ),
    ).rejects.toBeInstanceOf(ConditionValidationError);
    await createEmailComponent({
      slug: 'probe',
      locale: 'en',
      ownerModel: 'default',
      componentSlugs: [],
      mjml: `{{#each data.items as=i}}{{#if rule=${probe}}}LEAK{{/if}}{{/each}}`,
    });

    await expect(
      saveEmailTemplate(input('embedder', '{{#component:probe}}{{/component:probe}}'), { lens }),
    ).rejects.toBeInstanceOf(ConditionValidationError);
  });
});
