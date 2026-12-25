import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  cleanupTouchedTables,
  createOrganization,
  createSpace,
  nextFactorySequenceNumber,
} from '@template/db/test';
import { DependentTemplateError } from '@template/email/errors/DependentTemplateError';
import { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { TokenValidationError } from '@template/email/errors/TokenValidationError';
import {
  hydrateEmailComponentTagsFromOwnerCascade,
  saveEmailComponent,
  saveEmailTemplate,
  validateEmailTemplateSave,
} from '@template/email/render';
import { defaultEmailLens } from '@template/email/rules';

const slug = (prefix: string) => `${prefix}-${nextFactorySequenceNumber()}`;

const wrapDoc = (body: string) =>
  `<mjml><mj-body><mj-section><mj-column>${body}</mj-column></mj-section></mj-body></mjml>`;

const unsubText = '<mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text>';

describe('validateEmailTemplateSave (dry run) & saveEmailComponent (nested + inherited dependents)', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('validateEmailTemplateSave validates and decomposes without writing rows to Postgres', async () => {
    const templateSlug = slug('dry-run-tpl');
    const componentSlug = slug('dry-run-cmp');

    const validated = await validateEmailTemplateSave({
      slug: templateSlug,
      name: 'Dry run',
      subject: 'Hello',
      mjml: wrapDoc(
        `{{#component:${componentSlug}}}<mj-text>Header</mj-text>{{/component:${componentSlug}}}${unsubText}`,
      ),
      ownerModel: 'default',
    });

    expect(validated.template.slug).toBe(templateSlug);
    expect(validated.template.mjml).toContain(
      `{{#component:${componentSlug}}}{{/component:${componentSlug}}}`,
    );
    expect(validated.components).toHaveLength(1);
    expect(validated.components[0]?.slug).toBe(componentSlug);
    expect(validated.composed).toContain('<mj-text>Header</mj-text>');

    // Zero DB writes occurred.
    expect(await db.emailTemplate.count({ where: { slug: templateSlug } })).toBe(0);
    expect(await db.emailComponent.count({ where: { slug: componentSlug } })).toBe(0);

    // Invalid non-system template without unsubscribe fails in dry run with zero writes.
    await expect(
      validateEmailTemplateSave({
        slug: slug('dry-run-bad'),
        name: 'Bad',
        subject: 'Hi',
        mjml: wrapDoc('<mj-text>No unsub</mj-text>'),
        ownerModel: 'default',
      }),
    ).rejects.toThrow(TokenValidationError);
  });

  it('saveEmailComponent saves nested inline components depth-first, hydrates cleanly, and rejects cycles', async () => {
    const outerSlug = slug('outer-cmp');
    const innerSlug = slug('inner-cmp');

    const { component, nestedComponents } = await saveEmailComponent({
      slug: outerSlug,
      mjml: `<mj-text>Outer</mj-text>{{#component:${innerSlug}}}<mj-text>Inner</mj-text>{{/component:${innerSlug}}}`,
      ownerModel: 'default',
    });

    expect(nestedComponents.map((row) => row.slug)).toEqual([innerSlug]);
    expect(component.componentSlugs).toEqual([innerSlug]);
    expect(component.mjml).toBe(
      `<mj-text>Outer</mj-text>{{#component:${innerSlug}}}{{/component:${innerSlug}}}`,
    );

    // Hydrating returns the nested inline body; re-saving it writes zero nested updates.
    const hydrated = await hydrateEmailComponentTagsFromOwnerCascade(component.mjml, {
      ownerModel: 'default',
      locale: 'en',
    });
    expect(hydrated).toContain(
      `{{#component:${innerSlug}}}<mj-text>Inner</mj-text>{{/component:${innerSlug}}}`,
    );

    const resaved = await saveEmailComponent({
      slug: outerSlug,
      mjml: hydrated,
      ownerModel: 'default',
    });
    expect(resaved.nestedComponents).toHaveLength(0);

    // Self-reference and mutual nested cycles are refused before writing.
    await expect(
      saveEmailComponent({
        slug: outerSlug,
        mjml: `<mj-text>Loop</mj-text>{{#component:${outerSlug}}}{{/component:${outerSlug}}}`,
        ownerModel: 'default',
      }),
    ).rejects.toThrow(EmailRenderError);

    const aSlug = slug('cycle-a');
    const bSlug = slug('cycle-b');
    await expect(
      saveEmailComponent({
        slug: aSlug,
        mjml: `{{#component:${bSlug}}}{{#component:${aSlug}}}{{/component:${aSlug}}}{{/component:${bSlug}}}`,
        ownerModel: 'default',
      }),
    ).rejects.toThrow(EmailRenderError);
  });

  it('Space overriding a shared footer validates inherited Org templates rendered in Space scope', async () => {
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: org });
    const tplSlug = slug('org-welcome');
    const footerSlug = slug('shared-footer');
    const lens = defaultEmailLens;
    const lensFor = async () => lens;

    await saveEmailTemplate(
      {
        slug: tplSlug,
        name: 'Org welcome',
        subject: 'Welcome',
        mjml: wrapDoc(
          `<mj-text>Body</mj-text>{{#component:${footerSlug}}}${unsubText}{{/component:${footerSlug}}}`,
        ),
        ownerModel: 'Organization',
        organizationId: org.id,
        inheritToSpaces: true,
      },
      { lens, lensFor },
    );

    // Valid Space footer override keeping unsubscribe passes.
    const validOverride = await saveEmailComponent(
      {
        slug: footerSlug,
        mjml: `<mj-text>Space footer</mj-text>${unsubText}`,
        ownerModel: 'Space',
        organizationId: org.id,
        spaceId: space.id,
      },
      { lens, lensFor },
    );
    expect(validOverride.component.ownerModel).toBe('Space');

    // Space footer override dropping unsubscribe breaks the inherited Org template in Space scope.
    await expect(
      saveEmailComponent(
        {
          slug: footerSlug,
          mjml: '<mj-text>Space footer without unsub</mj-text>',
          ownerModel: 'Space',
          organizationId: org.id,
          spaceId: space.id,
        },
        { lens, lensFor },
      ),
    ).rejects.toThrow(DependentTemplateError);

    // Space footer override referencing a forbidden token breaks the inherited Org template.
    await expect(
      saveEmailComponent(
        {
          slug: footerSlug,
          mjml: `<mj-text>{{recipient.nonexistentField}}</mj-text>${unsubText}`,
          ownerModel: 'Space',
          organizationId: org.id,
          spaceId: space.id,
        },
        { lens, lensFor },
      ),
    ).rejects.toThrow(DependentTemplateError);
  });

  it('names what is wrong with a bad component, not the parents it was tried in', async () => {
    for (const mjml of [
      '<mj-text bogus="1">Hi</mj-text>',
      '<mj-column bogus="1"><mj-text>Hi</mj-text></mj-column>',
    ]) {
      await expect(
        saveEmailComponent({ slug: slug('bad-mjml'), mjml, ownerModel: 'default' }),
      ).rejects.toThrow(
        /^Invalid MJML:\n {2}line 1, mj-(text|column): Attribute bogus is illegal$/,
      );
    }
  });
});
