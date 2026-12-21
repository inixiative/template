import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import {
  cleanupTouchedTables,
  createOrganization,
  createSpace,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import {
  computeEmailComponentDeleteImpact,
  computeEmailTemplateDeleteImpact,
  saveEmailComponent,
  saveEmailTemplate,
} from '@template/email/render';

const slug = (prefix: string) => `${prefix}-${nextFactorySequenceNumber()}`;

const wrapDoc = (body: string) =>
  `<mjml><mj-body><mj-section><mj-column>${body}</mj-column></mj-section></mj-body></mjml>`;

const unsubText = '<mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text>';

describe('computeEmailComponentDeleteImpact & computeEmailTemplateDeleteImpact', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('reports unshadowed vs degraded component delete impact across Space/Org cascade and checks fallback health', async () => {
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: org });
    const footerSlug = slug('impact-footer');
    const missingChildSlug = slug('missing-child');
    const tplSlug = slug('impact-tpl');

    // Org has template + footer.
    await saveEmailTemplate({
      slug: tplSlug,
      name: 'Org welcome',
      subject: 'Hi',
      mjml: wrapDoc(
        `<mj-text>Hi</mj-text>{{#component:${footerSlug}}}${unsubText}{{/component:${footerSlug}}}`,
      ),
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });

    // Space overrides footer cleanly -> deleting Space's override unshadows Org's healthy footer.
    const { component: spaceFooter } = await saveEmailComponent({
      slug: footerSlug,
      mjml: `<mj-text>Space footer</mj-text>${unsubText}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await computeEmailComponentDeleteImpact(spaceFooter)).toEqual({
      unshadowedTemplateCount: 1,
      degradedTemplateCount: 0,
    });

    // If the Org fallback itself references a missing child component, deleting Space's override
    // degrades the inherited template instead of counting it as healthy/unshadowed.
    await saveEmailComponent({
      slug: footerSlug,
      mjml: `{{#component:${missingChildSlug}}}{{/component:${missingChildSlug}}}${unsubText}`,
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    expect(await computeEmailComponentDeleteImpact(spaceFooter)).toEqual({
      unshadowedTemplateCount: 0,
      degradedTemplateCount: 1,
    });

    // Deleting Org's footer (no default fallback) degrades Org's own template.
    const orgFooter = await db.emailComponent.findFirstOrThrow({
      where: { slug: footerSlug, ownerModel: 'Organization', organizationId: org.id },
    });
    expect(await computeEmailComponentDeleteImpact(orgFooter)).toEqual({
      unshadowedTemplateCount: 0,
      degradedTemplateCount: 1,
    });
  });

  it('computes template override counts across the inverse owner cascade', async () => {
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: org });
    const { entity: user } = await createUser();
    const tplSlug = slug('override-tpl');
    const baseMjml = wrapDoc(`<mj-text>Hi</mj-text>${unsubText}`);

    const { template: defTpl } = await saveEmailTemplate({
      slug: tplSlug,
      name: 'Default',
      subject: 'Hi',
      mjml: baseMjml,
      ownerModel: 'default',
    });
    const { template: orgTpl } = await saveEmailTemplate({
      slug: tplSlug,
      name: 'Org',
      subject: 'Hi',
      mjml: baseMjml,
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    const { template: spaceTpl } = await saveEmailTemplate({
      slug: tplSlug,
      name: 'Space',
      subject: 'Hi',
      mjml: baseMjml,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    await saveEmailTemplate({
      slug: tplSlug,
      name: 'User',
      subject: 'Hi',
      mjml: baseMjml,
      ownerModel: 'User',
      userId: user.id,
    });

    expect(await computeEmailTemplateDeleteImpact(defTpl)).toEqual({ overrideCount: 3 });
    expect(await computeEmailTemplateDeleteImpact(orgTpl)).toEqual({ overrideCount: 1 });
    expect(await computeEmailTemplateDeleteImpact(spaceTpl)).toEqual({ overrideCount: 0 });

    const nonInheritingOrgTpl = await db.emailTemplate.update({
      where: { id: orgTpl.id },
      data: { inheritToSpaces: false },
    });
    expect(await computeEmailTemplateDeleteImpact(nonInheritingOrgTpl)).toEqual({
      overrideCount: 0,
    });
  });
});
