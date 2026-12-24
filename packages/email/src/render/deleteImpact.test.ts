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
  fetchEmailComponentDeleteImpact,
  fetchEmailTemplateDeleteImpact,
  saveEmailComponent,
  saveEmailTemplate,
} from '@template/email/render';

const slug = (prefix: string) => `${prefix}-${nextFactorySequenceNumber()}`;

const wrapDoc = (body: string) =>
  `<mjml><mj-body><mj-section><mj-column>${body}</mj-column></mj-section></mj-body></mjml>`;

const unsubText = '<mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text>';

describe('fetchEmailComponentDeleteImpact & fetchEmailTemplateDeleteImpact', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('reports fallback vs degraded component delete impact across Space/Org cascade and checks fallback health', async () => {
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

    // Space overrides footer cleanly -> deleting Space's override falls back to Org's healthy footer.
    const { component: spaceFooter } = await saveEmailComponent({
      slug: footerSlug,
      mjml: `<mj-text>Space footer</mj-text>${unsubText}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(spaceFooter)).toEqual({
      fallbackTemplateCount: 1,
      degradedTemplateCount: 0,
    });

    // If the Org fallback itself references a missing child component (e.g. a nested child was
    // later deleted), deleting Space's override degrades the inherited template instead of
    // counting it as a healthy fallback.
    const orgFooter = await db.emailComponent.findFirstOrThrow({
      where: { slug: footerSlug, ownerModel: 'Organization', organizationId: org.id },
    });
    await db.emailComponent.update({
      where: { id: orgFooter.id },
      data: {
        mjml: `{{#component:${missingChildSlug}}}{{/component:${missingChildSlug}}}${unsubText}`,
        componentSlugs: [missingChildSlug],
      },
    });
    expect(await fetchEmailComponentDeleteImpact(spaceFooter)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });

    // Deleting Org's footer (no default fallback) degrades Org's own template.
    expect(await fetchEmailComponentDeleteImpact(orgFooter)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });
  });

  it('counts admin templates when deleting a default component and flags fallback missing unsubscribe as degraded', async () => {
    const footerSlug = slug('default-admin-footer');
    const adminTplSlug = slug('admin-tpl');

    const { component: defFooter } = await saveEmailComponent({
      slug: footerSlug,
      mjml: `<mj-text>Default footer</mj-text>${unsubText}`,
      ownerModel: 'default',
    });
    await saveEmailTemplate({
      slug: adminTplSlug,
      name: 'Admin Digest',
      subject: 'Digest',
      mjml: wrapDoc(
        `<mj-text>Admin body</mj-text>{{#component:${footerSlug}}}{{/component:${footerSlug}}}`,
      ),
      ownerModel: 'admin',
    });

    expect(await fetchEmailComponentDeleteImpact(defFooter)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });

    // Space override provides the unsubscribe link; Org fallback omits it -> deleting Space's
    // override breaks the non-system Space template's unconditional unsubscribe requirement.
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: org });
    const unsubFooterSlug = slug('unsub-footer');
    await saveEmailComponent({
      slug: unsubFooterSlug,
      mjml: '<mj-text>Org footer without unsub</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    const { component: spaceFooter } = await saveEmailComponent({
      slug: unsubFooterSlug,
      mjml: `<mj-text>Space footer with unsub</mj-text>${unsubText}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    await saveEmailTemplate({
      slug: slug('space-only-tpl'),
      name: 'Space Promo',
      subject: 'Promo',
      mjml: wrapDoc(
        `<mj-text>Promo</mj-text>{{#component:${unsubFooterSlug}}}{{/component:${unsubFooterSlug}}}`,
      ),
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(spaceFooter)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });
  });

  it('counts default templates when deleting an admin component override and flags introduced circular_ref as degraded', async () => {
    const footerSlug = slug('admin-override-footer');
    await saveEmailComponent({
      slug: footerSlug,
      mjml: `<mj-text>Default footer</mj-text>${unsubText}`,
      ownerModel: 'default',
    });
    await saveEmailTemplate({
      slug: slug('default-welcome'),
      name: 'Default Welcome',
      subject: 'Welcome',
      mjml: wrapDoc(
        `<mj-text>Hello</mj-text>{{#component:${footerSlug}}}{{/component:${footerSlug}}}`,
      ),
      ownerModel: 'default',
    });
    const { component: adminFooter } = await saveEmailComponent({
      slug: footerSlug,
      mjml: `<mj-text>Admin footer</mj-text>${unsubText}`,
      ownerModel: 'admin',
    });
    expect(await fetchEmailComponentDeleteImpact(adminFooter)).toEqual({
      fallbackTemplateCount: 1,
      degradedTemplateCount: 0,
    });

    // Deleting a Space override can expose a cycle between Space Y -> Org X -> Space Y.
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: org });
    const xSlug = slug('cycle-x');
    const ySlug = slug('cycle-y');

    await saveEmailComponent({
      slug: ySlug,
      mjml: '<mj-text>Org Y</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailComponent({
      slug: xSlug,
      mjml: `<mj-text>Org X</mj-text>{{#component:${ySlug}}}{{/component:${ySlug}}}`,
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    const { component: spaceX } = await saveEmailComponent({
      slug: xSlug,
      mjml: `<mj-text>Space X</mj-text>${unsubText}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    await saveEmailComponent({
      slug: ySlug,
      mjml: `<mj-text>Space Y</mj-text>{{#component:${xSlug}}}{{/component:${xSlug}}}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    await saveEmailTemplate({
      slug: slug('space-cycle-tpl'),
      name: 'Space Cycle',
      subject: 'Hi',
      mjml: wrapDoc(
        `<mj-text>Hi</mj-text>{{#component:${ySlug}}}{{/component:${ySlug}}}${unsubText}`,
      ),
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(spaceX)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });
  });

  it('fetches template override counts across the inverse owner cascade', async () => {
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

    expect(await fetchEmailTemplateDeleteImpact(defTpl)).toEqual({ overrideTemplateCount: 3 });
    expect(await fetchEmailTemplateDeleteImpact(orgTpl)).toEqual({ overrideTemplateCount: 1 });
    expect(await fetchEmailTemplateDeleteImpact(spaceTpl)).toEqual({ overrideTemplateCount: 0 });

    const nonInheritingOrgTpl = await db.emailTemplate.update({
      where: { id: orgTpl.id },
      data: { inheritToSpaces: false },
    });
    expect(await fetchEmailTemplateDeleteImpact(nonInheritingOrgTpl)).toEqual({
      overrideTemplateCount: 0,
    });
  });

  it('counts inherited templates that resolve a component through a downstream component override or slot, deduplicates per template with degraded winning, and respects inheritToSpaces and shadows', async () => {
    const { entity: org } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization: org });

    // 1. Space overrides Org layout to embed Org target component D.
    const layoutSlug = slug('space-bridge-layout');
    const targetSlug = slug('space-bridge-target');
    const { component: orgTarget } = await saveEmailComponent({
      slug: targetSlug,
      mjml: '<mj-text>Org target</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailComponent({
      slug: layoutSlug,
      mjml: '<mj-text>Org plain layout</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailTemplate({
      slug: slug('org-bridge-tpl'),
      name: 'Org bridge',
      subject: 'Hi',
      mjml: wrapDoc(`{{#component:${layoutSlug}}}{{/component:${layoutSlug}}}${unsubText}`),
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailComponent({
      slug: layoutSlug,
      mjml: `<mj-text>Space layout</mj-text>{{#component:${targetSlug}}}{{/component:${targetSlug}}}`,
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(orgTarget)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });

    // If Org target sets inheritToSpaces=false, Space cannot resolve it.
    const nonInheritingTarget = await db.emailComponent.update({
      where: { id: orgTarget.id },
      data: { inheritToSpaces: false },
    });
    expect(await fetchEmailComponentDeleteImpact(nonInheritingTarget)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 0,
    });
    await db.emailComponent.update({
      where: { id: orgTarget.id },
      data: { inheritToSpaces: true },
    });

    // If Space overrides the target component itself, Space resolves its own copy, not Org target.
    await saveEmailComponent({
      slug: targetSlug,
      mjml: '<mj-text>Space target</mj-text>',
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(orgTarget)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 0,
    });

    // 2. Slot activation: Org template passes Org D into a header slot that only Space's layout exposes.
    const slotLayoutSlug = slug('slot-activation-layout');
    const slotTargetSlug = slug('slot-activation-target');
    const { component: slotTarget } = await saveEmailComponent({
      slug: slotTargetSlug,
      mjml: '<mj-text>Slot target</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailComponent({
      slug: slotLayoutSlug,
      mjml: '<mj-text>Org layout without header slot</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailTemplate({
      slug: slug('slot-activation-tpl'),
      name: 'Slot activation',
      subject: 'Hi',
      mjml: wrapDoc(
        `{{#component:${slotLayoutSlug}}}{{#slot:header}}{{#component:${slotTargetSlug}}}{{/component:${slotTargetSlug}}}{{/slot:header}}{{/component:${slotLayoutSlug}}}${unsubText}`,
      ),
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailComponent({
      slug: slotLayoutSlug,
      mjml: '{{#slot:header:default}}<mj-text>Default header</mj-text>{{/slot:header:default}}<mj-text>Space layout</mj-text>',
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(slotTarget)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });

    // 3. Multi-scope dedupe & degraded-wins: Org template falls back cleanly at Org scope, but Space's
    // override of the fallback's child component is broken -> counted once as degraded.
    const fallbackTargetSlug = slug('multi-scope-target');
    const fallbackChildSlug = slug('multi-scope-child');
    const missingLeafSlug = slug('multi-scope-missing');
    await saveEmailComponent({
      slug: fallbackChildSlug,
      mjml: '<mj-text>Default child</mj-text>',
      ownerModel: 'default',
    });
    await saveEmailComponent({
      slug: fallbackTargetSlug,
      mjml: `{{#component:${fallbackChildSlug}}}{{/component:${fallbackChildSlug}}}`,
      ownerModel: 'default',
    });
    const { component: orgFallbackTarget } = await saveEmailComponent({
      slug: fallbackTargetSlug,
      mjml: '<mj-text>Org healthy target</mj-text>',
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    await saveEmailTemplate({
      slug: slug('multi-scope-tpl'),
      name: 'Multi scope',
      subject: 'Hi',
      mjml: wrapDoc(
        `{{#component:${fallbackTargetSlug}}}{{/component:${fallbackTargetSlug}}}${unsubText}`,
      ),
      ownerModel: 'Organization',
      organizationId: org.id,
      inheritToSpaces: true,
    });
    // Both Org and Space fall back cleanly when Space child is healthy -> counted once as fallback.
    const { component: spaceChild } = await saveEmailComponent({
      slug: fallbackChildSlug,
      mjml: '<mj-text>Space healthy child</mj-text>',
      ownerModel: 'Space',
      organizationId: org.id,
      spaceId: space.id,
    });
    expect(await fetchEmailComponentDeleteImpact(orgFallbackTarget)).toEqual({
      fallbackTemplateCount: 1,
      degradedTemplateCount: 0,
    });

    // Break Space's child -> Org falls back cleanly, Space degrades -> degraded wins, still counted once.
    await db.emailComponent.update({
      where: { id: spaceChild.id },
      data: {
        mjml: `{{#component:${missingLeafSlug}}}{{/component:${missingLeafSlug}}}`,
        componentSlugs: [missingLeafSlug],
      },
    });
    expect(await fetchEmailComponentDeleteImpact(orgFallbackTarget)).toEqual({
      fallbackTemplateCount: 0,
      degradedTemplateCount: 1,
    });
  });
});
