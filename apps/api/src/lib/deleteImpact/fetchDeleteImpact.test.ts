import { afterEach, describe, expect, it } from 'bun:test';
import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import {
  ArtifactKind,
  ArtifactOwnerModel,
  InquiryResourceModel,
  InquiryStatus,
  Role,
} from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createArtifact,
  createArtifactPermission,
  createArtifactPlacement,
  createCustomerRelationship,
  createEmailComponent,
  createEmailTemplate,
  createFileVersion,
  createInquiry,
  createIntegration,
  createIntegrationResource,
  createOrganization,
  createOrganizationUser,
  createProject,
  createProjectIntegration,
  createProjectIntegrationResource,
  createResourceBinding,
  createSegment,
  createSegmentMember,
  createSetting,
  createSpace,
  createTag,
  createTagAttachment,
  createTagCategory,
  createToken,
  createUser,
  createWebhookEvent,
  createWebhookSubscription,
  nextFactorySequenceNumber,
  storeEntitlements,
} from '@template/db/test';
import { saveEmailComponent, saveEmailTemplate } from '@template/email/render';
import {
  type CloseOnParentDeleteRule,
  fetchRowsToClose,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { fetchOwnerRootArtifact } from '#/modules/artifact/services/artifactOwner';
import { fetchReparentedArtifactCount } from '#/modules/artifact/services/fetchReparentedArtifactCount';
import { inquiryCancellation } from '#/modules/inquiry/services/inquiryCancellation';
import { inquiryTerminalStatuses } from '#/modules/inquiry/validations/validateInquiryStatus';
import { segmentRuleStates } from '#/modules/segment/services/segmentRuleHealth';

const acmeEmailRule = {
  field: 'customerUser.email',
  operator: Operator.endsWith,
  value: '@acme.test',
};

const inSegment = (segmentId: string) => ({
  field: 'segmentMembers',
  arrayOperator: 'any',
  condition: { field: 'segment.id', operator: Operator.equals, value: segmentId },
});

const componentTag = (slug: string) => `{{#component:${slug}}}{{/component:${slug}}}`;

const wrapEmailMjml = (body: string) =>
  `<mjml><mj-body><mj-section><mj-column><mj-text>${body}</mj-text><mj-text><a href="{{system.unsubscribeUrl}}">Unsubscribe</a></mj-text></mj-column></mj-section></mj-body></mjml>`;

const emailInSegmentBlock = (segmentId: string) => {
  const rule = {
    field: 'recipient.customerRelationshipsAsCustomer',
    arrayOperator: 'any',
    condition: {
      field: 'segmentMembers',
      arrayOperator: 'any',
      condition: { field: 'segment.id', operator: Operator.equals, value: segmentId },
    },
  };
  return `{{#if rule=${JSON.stringify(rule)}}}VIP{{/if}}`;
};

describe('fetchDeleteImpact — lifecycle parity', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('Project: matches actual removed tombstones, canceled open inquiries, surviving entitlement references, and degraded rules', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: user } = await createUser();
    const { entity: project } = await createProject(
      { ownerModel: 'Organization' },
      { organization },
    );
    const { entity: integration } = await createIntegration(
      { ownerModel: 'Organization' },
      { organization },
    );
    const { entity: resource } = await createIntegrationResource({}, { integration });
    const { entity: projectIntegration } = await createProjectIntegration(
      {},
      { project, integration },
    );
    await createProjectIntegrationResource(
      {},
      { project, integrationResource: resource, projectIntegration },
    );
    await createSetting(
      { resourceModel: 'Project', key: 'general.defaultTimezone', valueText: 'UTC' },
      { project },
    );
    const { entity: tagCategory } = await createTagCategory(
      { ownerModel: 'Organization' },
      { organization },
    );
    const { entity: tag } = await createTag(
      { ownerModel: 'Organization' },
      { organization, tagCategory },
    );
    await createTagAttachment({ resourceModel: 'Project', tagId: tag.id }, { project });

    const { entity: openInquiry } = await createInquiry({
      sourceModel: InquiryResourceModel.Project,
      sourceProjectId: project.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: user.id,
      status: InquiryStatus.sent,
    });
    const { entity: closedInquiry } = await createInquiry({
      sourceModel: InquiryResourceModel.Project,
      sourceProjectId: project.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: user.id,
      status: InquiryStatus.denied,
    });

    const { entity: externalToken } = await createToken(
      { ownerModel: 'Organization' },
      { organization },
    );
    const [anchoredGrant] = await storeEntitlements({ model: 'Token', row: externalToken }, [
      {
        resource: 'Project',
        actions: ['read'],
        sourceModel: 'Project',
        sourceId: project.id,
        where: { field: 'id', operator: Operator.equals, value: project.id },
      },
    ]);

    const impact = await fetchDeleteImpact('Project', project);
    expect(impact).toEqual({
      removed: {
        ProjectIntegration: 1,
        ProjectIntegrationResource: 1,
        Setting: 1,
        TagAttachment: 1,
      },
      closed: { Inquiry: 1 },
      degraded: { Entitlement: 1 },
      references: { Entitlement: 1 },
    });

    const deleted = await db.project.update({
      where: { id: project.id },
      data: { deletedAt: new Date() },
    });
    const { deletedAt } = deleted;
    expect(deletedAt).not.toBeNull();

    const [
      tombstonedProjectIntegrations,
      tombstonedResources,
      tombstonedSettings,
      tombstonedTagAttachments,
      openAfter,
      closedAfter,
      grantAfter,
      degradedEdges,
    ] = await Promise.all([
      db.withDeleted(() => db.projectIntegration.count({ where: { deletedAt } })),
      db.withDeleted(() => db.projectIntegrationResource.count({ where: { deletedAt } })),
      db.withDeleted(() => db.setting.count({ where: { deletedAt } })),
      db.withDeleted(() => db.tagAttachment.count({ where: { deletedAt } })),
      db.inquiry.findUniqueOrThrow({ where: { id: openInquiry.id } }),
      db.inquiry.findUniqueOrThrow({ where: { id: closedInquiry.id } }),
      db.entitlement.findUniqueOrThrow({ where: { id: anchoredGrant!.id } }),
      db.ruleReference.findMany({
        where: { sourceModel: 'Entitlement', sourceId: anchoredGrant!.id },
      }),
    ]);

    expect(tombstonedProjectIntegrations).toBe(impact.removed.ProjectIntegration);
    expect(tombstonedResources).toBe(impact.removed.ProjectIntegrationResource);
    expect(tombstonedSettings).toBe(impact.removed.Setting);
    expect(tombstonedTagAttachments).toBe(impact.removed.TagAttachment);
    expect(openAfter.status).toBe(InquiryStatus.canceled);
    expect(closedAfter.status).toBe(InquiryStatus.denied);
    expect(grantAfter.sourceDeletedAt).toEqual(deletedAt);
    expect(degradedEdges[0]?.targetDeletedAt).toEqual(deletedAt);
  });

  it('Integration: deduplicates diamond ProjectIntegrationResource, handles Token -> Entitlement & WebhookSubscription, omits excluded WebhookEvent and removed entitlements from references and degraded', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: user } = await createUser();
    const { entity: project } = await createProject(
      { ownerModel: 'Organization' },
      { organization },
    );
    const { entity: integration } = await createIntegration(
      { ownerModel: 'Organization' },
      { organization },
    );
    const { entity: integrationResource } = await createIntegrationResource({}, { integration });
    const { entity: projectIntegration } = await createProjectIntegration(
      {},
      { project, integration },
    );
    await createProjectIntegrationResource(
      {},
      { project, integrationResource, projectIntegration },
    );

    const { entity: integrationToken } = await createToken(
      { ownerModel: 'Integration' },
      { integration },
    );
    await storeEntitlements({ model: 'Token', row: integrationToken }, [
      {
        resource: 'Project',
        actions: ['read'],
        sourceModel: 'Project',
        sourceId: project.id,
      },
    ]);
    await storeEntitlements({ model: 'Integration', row: integration }, [
      {
        resource: 'Integration',
        actions: ['read'],
        sourceModel: 'Integration',
        sourceId: integration.id,
        where: { field: 'id', operator: Operator.equals, value: integration.id },
      },
    ]);

    const { entity: externalToken } = await createToken(
      { ownerModel: 'Organization' },
      { organization },
    );
    const [externalGrant] = await storeEntitlements({ model: 'Token', row: externalToken }, [
      {
        resource: 'Integration',
        actions: ['operate'],
        sourceModel: 'Integration',
        sourceId: integration.id,
      },
    ]);

    const { entity: webhookSubscription } = await createWebhookSubscription(
      {
        ownerModel: 'Organization',
        resourceModel: 'CustomerRelationship',
        integrationId: integration.id,
      },
      { organization },
    );
    await createWebhookEvent({}, { webhookSubscription });

    const { entity: selfInquiry } = await createInquiry({
      sourceModel: InquiryResourceModel.Integration,
      sourceIntegrationId: integration.id,
      targetModel: InquiryResourceModel.Token,
      targetTokenId: integrationToken.id,
      status: InquiryStatus.sent,
    });
    const { entity: tokenInquiry } = await createInquiry({
      sourceModel: InquiryResourceModel.Token,
      sourceTokenId: integrationToken.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: user.id,
      status: InquiryStatus.sent,
    });

    const impact = await fetchDeleteImpact('Integration', integration);
    expect(impact).toEqual({
      removed: {
        Entitlement: 2,
        IntegrationResource: 1,
        ProjectIntegration: 1,
        ProjectIntegrationResource: 1,
        Token: 1,
        WebhookSubscription: 1,
      },
      closed: { Inquiry: 2 },
      degraded: {},
      references: { Entitlement: 1 },
    });

    const deleted = await db.integration.update({
      where: { id: integration.id },
      data: { deletedAt: new Date() },
    });
    const { deletedAt } = deleted;

    expect(
      await db.withDeleted(() => db.projectIntegrationResource.count({ where: { deletedAt } })),
    ).toBe(1);
    expect(await db.withDeleted(() => db.entitlement.count({ where: { deletedAt } }))).toBe(2);
    expect(await db.webhookSubscription.count({ where: { id: webhookSubscription.id } })).toBe(0);
    expect((await db.inquiry.findUniqueOrThrow({ where: { id: selfInquiry.id } })).status).toBe(
      InquiryStatus.canceled,
    );
    expect((await db.inquiry.findUniqueOrThrow({ where: { id: tokenInquiry.id } })).status).toBe(
      InquiryStatus.canceled,
    );
    expect(
      (await db.entitlement.findUniqueOrThrow({ where: { id: externalGrant!.id } }))
        .sourceDeletedAt,
    ).toEqual(deletedAt);
  });

  it('Segment: walks transitive Segment -> Segment -> EmailTemplate, counts direct EmailComponent, deduplicates diamonds, subtracts already-degraded sources, and stops Entitlement propagation beyond direct references', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization });
    const { entity: customer } = await createUser();
    const { entity: relationship } = await createCustomerRelationship({
      customerModel: 'User',
      customerUserId: customer.id,
      providerModel: 'Space',
      providerSpaceId: space.id,
    });

    const { entity: segmentA } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailRule },
      { space },
    );
    await createSegmentMember({}, { segment: segmentA, customerRelationship: relationship });

    const { entity: segmentB } = await createSegment(
      { ownerModel: 'Space', conditions: inSegment(segmentA.id) },
      { space },
    );
    const { entity: segmentC } = await createSegment(
      {
        ownerModel: 'Space',
        conditions: { all: [inSegment(segmentA.id), inSegment(segmentB.id)] },
      },
      { space },
    );

    await createEmailTemplate(
      {
        slug: `promo-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(emailInSegmentBlock(segmentC.id)),
      },
      { space },
    );

    const badgeSlug = `badge-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: badgeSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}</mj-text>`,
      },
      { space },
    );

    const { entity: deletedTarget } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailRule },
      { space },
    );
    const { entity: alreadyDegradedSegment } = await createSegment(
      {
        ownerModel: 'Space',
        conditions: { all: [inSegment(segmentA.id), inSegment(deletedTarget.id)] },
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `already-degraded-transitive-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(emailInSegmentBlock(alreadyDegradedSegment.id)),
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `already-degraded-mixed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(
          `${emailInSegmentBlock(segmentA.id)}${emailInSegmentBlock(alreadyDegradedSegment.id)}`,
        ),
      },
      { space },
    );
    await createEmailComponent(
      {
        slug: `already-degraded-badge-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}${emailInSegmentBlock(deletedTarget.id)}</mj-text>`,
      },
      { space },
    );
    await db.segment.update({ where: { id: deletedTarget.id }, data: { deletedAt: new Date() } });

    const { entity: token } = await createToken({ ownerModel: 'Space' }, { space });
    await storeEntitlements({ model: 'Token', row: token }, [
      {
        resource: 'Segment',
        actions: ['read'],
        sourceModel: 'Space',
        sourceId: space.id,
        where: { field: 'id', operator: Operator.equals, value: segmentA.id },
      },
      {
        resource: 'Segment',
        actions: ['read'],
        sourceModel: 'Space',
        sourceId: space.id,
        where: { field: 'id', operator: Operator.equals, value: segmentB.id },
      },
    ]);

    const impact = await fetchDeleteImpact('Segment', segmentA);
    expect(impact).toEqual({
      removed: { SegmentMember: 1 },
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 1, Entitlement: 1, Segment: 2 },
      references: {},
    });

    expect(await fetchDeleteImpact('Segment', alreadyDegradedSegment)).toEqual({
      removed: {},
      closed: {},
      degraded: {},
      references: {},
    });

    await db.segment.update({ where: { id: segmentA.id }, data: { deletedAt: new Date() } });
    const states = await segmentRuleStates([segmentB, segmentC, alreadyDegradedSegment]);
    expect(states.get(segmentB.id)?.issues.length).toBeGreaterThan(0);
    expect(states.get(segmentC.id)?.issues.length).toBeGreaterThan(0);
  });

  it('Segment: counts healthy EmailTemplates resolving a degraded EmailComponent (including default templates with org overrides), deduplicates direct references, and skips already-degraded templates', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: otherOrganization } = await createOrganization();
    const { entity: segment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );
    const { entity: deletedSegment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );

    const bannerSlug = `banner-${nextFactorySequenceNumber()}`;
    const secondBannerSlug = `second-banner-${nextFactorySequenceNumber()}`;
    const alreadyDegradedBannerSlug = `already-degraded-banner-${nextFactorySequenceNumber()}`;
    const nestedOuterSlug = `nested-outer-${nextFactorySequenceNumber()}`;

    await createEmailComponent(
      {
        slug: bannerSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: secondBannerSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: alreadyDegradedBannerSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(deletedSegment.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: nestedOuterSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${componentTag(bannerSlug)}</mj-text>`,
        componentSlugs: [bannerSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `org-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(componentTag(bannerSlug)),
        componentSlugs: [bannerSlug],
      },
      { organization },
    );

    const defaultTemplateWithOverriddenComponentSlug = `default-with-overridden-component-${nextFactorySequenceNumber()}`;
    await createEmailComponent({
      slug: bannerSlug,
      ownerModel: 'default',
      mjml: '<mj-text>Default banner</mj-text>',
    });
    await createEmailTemplate({
      slug: defaultTemplateWithOverriddenComponentSlug,
      ownerModel: 'default',
      mjml: wrapEmailMjml(componentTag(bannerSlug)),
      componentSlugs: [bannerSlug],
    });

    const overriddenTemplateSlug = `overridden-template-${nextFactorySequenceNumber()}`;
    await createEmailTemplate({
      slug: overriddenTemplateSlug,
      ownerModel: 'default',
      mjml: wrapEmailMjml(componentTag(bannerSlug)),
      componentSlugs: [bannerSlug],
    });
    await createEmailTemplate(
      {
        slug: overriddenTemplateSlug,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml('Plain org override'),
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `multi-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(
          `${componentTag(bannerSlug)}${componentTag(secondBannerSlug)}${componentTag(nestedOuterSlug)}`,
        ),
        componentSlugs: [bannerSlug, secondBannerSlug, nestedOuterSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `direct-and-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`${emailInSegmentBlock(segment.id)}${componentTag(bannerSlug)}`),
        componentSlugs: [bannerSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `already-degraded-rule-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`${emailInSegmentBlock(deletedSegment.id)}${componentTag(bannerSlug)}`),
        componentSlugs: [bannerSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `already-degraded-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(
          `${componentTag(alreadyDegradedBannerSlug)}${componentTag(bannerSlug)}`,
        ),
        componentSlugs: [alreadyDegradedBannerSlug, bannerSlug],
      },
      { organization },
    );

    const missingSlug = `does-not-exist-${nextFactorySequenceNumber()}`;
    await createEmailTemplate(
      {
        slug: `already-missing-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`${componentTag(missingSlug)}${componentTag(bannerSlug)}`),
        componentSlugs: [missingSlug, bannerSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `direct-with-missing-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`${emailInSegmentBlock(segment.id)}${componentTag(missingSlug)}`),
        componentSlugs: [missingSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `direct-with-already-degraded-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(
          `${emailInSegmentBlock(segment.id)}${componentTag(alreadyDegradedBannerSlug)}`,
        ),
        componentSlugs: [alreadyDegradedBannerSlug],
      },
      { organization },
    );

    await createEmailTemplate(
      {
        slug: `other-org-embed-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(componentTag(bannerSlug)),
        componentSlugs: [bannerSlug],
      },
      { organization: otherOrganization },
    );

    await db.segment.update({ where: { id: deletedSegment.id }, data: { deletedAt: new Date() } });

    const impact = await fetchDeleteImpact('Segment', segment);
    expect(impact).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 2, EmailTemplate: 4 },
      references: {},
    });
  });

  it('Segment: ignores components replaced by a slot override when counting newly degraded templates', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: segment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );
    const { entity: deletedSegment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );

    const healthyBannerSlug = `override-healthy-banner-${nextFactorySequenceNumber()}`;
    const alreadyDegradedBannerSlug = `override-already-degraded-banner-${nextFactorySequenceNumber()}`;
    const healthyLayoutSlug = `override-healthy-layout-${nextFactorySequenceNumber()}`;
    const alreadyDegradedLayoutSlug = `override-already-degraded-layout-${nextFactorySequenceNumber()}`;

    await saveEmailComponent({
      slug: healthyBannerSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
    });
    await saveEmailComponent({
      slug: alreadyDegradedBannerSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `<mj-text>${emailInSegmentBlock(deletedSegment.id)}</mj-text>`,
    });
    await saveEmailComponent({
      slug: healthyLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `{{#slot:header:default}}${componentTag(healthyBannerSlug)}{{/slot:header:default}}<mj-text>Body</mj-text>`,
    });
    await saveEmailComponent({
      slug: alreadyDegradedLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `{{#slot:header:default}}${componentTag(alreadyDegradedBannerSlug)}{{/slot:header:default}}<mj-text>Body</mj-text>`,
    });

    await saveEmailTemplate({
      slug: `overridden-degraded-embed-${nextFactorySequenceNumber()}`,
      name: 'Overridden degraded embed',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: wrapEmailMjml(
        `{{#component:${healthyLayoutSlug}}}{{#slot:header}}<mj-text>Plain</mj-text>{{/slot:header}}{{/component:${healthyLayoutSlug}}}`,
      ),
    });

    await saveEmailTemplate({
      slug: `direct-with-overridden-already-degraded-embed-${nextFactorySequenceNumber()}`,
      name: 'Direct with overridden already-degraded embed',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: wrapEmailMjml(
        `${emailInSegmentBlock(segment.id)}{{#component:${alreadyDegradedLayoutSlug}}}{{#slot:header}}<mj-text>Plain</mj-text>{{/slot:header}}{{/component:${alreadyDegradedLayoutSlug}}}`,
      ),
    });

    await db.segment.update({ where: { id: deletedSegment.id }, data: { deletedAt: new Date() } });

    const impact = await fetchDeleteImpact('Segment', segment);
    expect(impact).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 1 },
      references: {},
    });
  });

  it('Segment: ignores rules written directly inside an overridden default slot when counting newly degraded templates', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: segment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );
    const { entity: deletedSegment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );

    const healthyRuleLayoutSlug = `direct-slot-healthy-layout-${nextFactorySequenceNumber()}`;
    const alreadyDegradedRuleLayoutSlug = `direct-slot-already-degraded-layout-${nextFactorySequenceNumber()}`;

    await saveEmailComponent({
      slug: healthyRuleLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `{{#slot:header:default}}<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>{{/slot:header:default}}<mj-text>Body</mj-text>`,
    });
    await saveEmailComponent({
      slug: alreadyDegradedRuleLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `{{#slot:header:default}}<mj-text>${emailInSegmentBlock(deletedSegment.id)}</mj-text>{{/slot:header:default}}<mj-text>Body</mj-text>`,
    });

    await saveEmailTemplate({
      slug: `overridden-direct-healthy-rule-${nextFactorySequenceNumber()}`,
      name: 'Overridden direct healthy rule',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: wrapEmailMjml(
        `{{#component:${healthyRuleLayoutSlug}}}{{#slot:header}}<mj-text>Plain</mj-text>{{/slot:header}}{{/component:${healthyRuleLayoutSlug}}}`,
      ),
    });

    await saveEmailTemplate({
      slug: `direct-with-overridden-already-degraded-rule-${nextFactorySequenceNumber()}`,
      name: 'Direct with overridden already-degraded rule',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: wrapEmailMjml(
        `${emailInSegmentBlock(segment.id)}{{#component:${alreadyDegradedRuleLayoutSlug}}}{{#slot:header}}<mj-text>Plain</mj-text>{{/slot:header}}{{/component:${alreadyDegradedRuleLayoutSlug}}}`,
      ),
    });

    const mixedLayoutSlug = `direct-slot-mixed-layout-${nextFactorySequenceNumber()}`;
    await saveEmailComponent({
      slug: mixedLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: `{{#slot:header:default}}<mj-text>${emailInSegmentBlock(deletedSegment.id)}</mj-text>{{/slot:header:default}}<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
    });
    await saveEmailTemplate({
      slug: `overrides-already-degraded-slot-keeps-healthy-body-${nextFactorySequenceNumber()}`,
      name: 'Overrides already-degraded slot keeps healthy body',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: wrapEmailMjml(
        `{{#component:${mixedLayoutSlug}}}{{#slot:header}}<mj-text>Plain</mj-text>{{/slot:header}}{{/component:${mixedLayoutSlug}}}`,
      ),
    });
    await saveEmailTemplate({
      slug: `renders-already-degraded-slot-and-healthy-body-${nextFactorySequenceNumber()}`,
      name: 'Renders already-degraded slot and healthy body',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      mjml: wrapEmailMjml(componentTag(mixedLayoutSlug)),
    });

    await db.segment.update({ where: { id: deletedSegment.id }, data: { deletedAt: new Date() } });

    const impact = await fetchDeleteImpact('Segment', segment);
    expect(impact).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 2 },
      references: {},
    });
  });

  it('Segment: still counts a directly referencing template when broken at its own scope but healthy under a downstream component override', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: user } = await createUser();
    const { entity: member } = await createOrganizationUser({}, { organization, user });
    const { entity: segment } = await createSegment(
      { ownerModel: 'User', conditions: acmeEmailRule },
      { user },
    );

    const bannerSlug = `member-override-banner-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: bannerSlug,
        ownerModel: 'OrganizationUser',
        mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
      },
      { organizationUser: member },
    );
    await createEmailTemplate(
      {
        slug: `user-direct-with-member-banner-${nextFactorySequenceNumber()}`,
        ownerModel: 'User',
        mjml: wrapEmailMjml(`${emailInSegmentBlock(segment.id)}${componentTag(bannerSlug)}`),
        componentSlugs: [bannerSlug],
      },
      { user },
    );

    const impact = await fetchDeleteImpact('Segment', segment);
    expect(impact).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 1 },
      references: {},
    });
  });

  it('Segment: counts inherited templates reaching a segmented component through a Space layout override or slot activation and ignores non-inheriting components', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization });
    const { entity: segment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );

    const overriddenLayoutSlug = `overridden-layout-${nextFactorySequenceNumber()}`;
    const segmentBannerSlug = `segment-banner-${nextFactorySequenceNumber()}`;
    await saveEmailComponent({
      slug: segmentBannerSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
    });
    await saveEmailComponent({
      slug: overriddenLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: '<mj-text>Org plain layout</mj-text>',
    });
    await saveEmailTemplate({
      slug: `overridden-layout-tpl-${nextFactorySequenceNumber()}`,
      name: 'Overridden layout template',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: wrapEmailMjml(componentTag(overriddenLayoutSlug)),
    });
    await saveEmailComponent({
      slug: overriddenLayoutSlug,
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
      mjml: `<mj-text>Space layout</mj-text>${componentTag(segmentBannerSlug)}`,
    });

    const slotLayoutSlug = `slot-activation-layout-${nextFactorySequenceNumber()}`;
    await saveEmailComponent({
      slug: slotLayoutSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: '<mj-text>Org layout without slot</mj-text>',
    });
    await saveEmailTemplate({
      slug: `slot-activation-tpl-${nextFactorySequenceNumber()}`,
      name: 'Slot activation template',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: wrapEmailMjml(
        `{{#component:${slotLayoutSlug}}}{{#slot:header}}${componentTag(segmentBannerSlug)}{{/slot:header}}{{/component:${slotLayoutSlug}}}`,
      ),
    });
    await saveEmailComponent({
      slug: slotLayoutSlug,
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
      mjml: '{{#slot:header:default}}<mj-text>Default</mj-text>{{/slot:header:default}}',
    });

    const nonInheritingBannerSlug = `non-inheriting-banner-${nextFactorySequenceNumber()}`;
    const layoutEmbeddingNonInheritingBannerSlug = `layout-embedding-non-inheriting-banner-${nextFactorySequenceNumber()}`;
    await saveEmailComponent({
      slug: nonInheritingBannerSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: false,
      mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
    });
    await saveEmailComponent({
      slug: layoutEmbeddingNonInheritingBannerSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: '<mj-text>Org plain layout</mj-text>',
    });
    await saveEmailTemplate({
      slug: `layout-embedding-non-inheriting-banner-tpl-${nextFactorySequenceNumber()}`,
      name: 'Layout embedding non-inheriting banner',
      subject: 'Hello',
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: wrapEmailMjml(componentTag(layoutEmbeddingNonInheritingBannerSlug)),
    });
    await createEmailComponent(
      {
        slug: layoutEmbeddingNonInheritingBannerSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>Space layout</mj-text>${componentTag(nonInheritingBannerSlug)}`,
        componentSlugs: [nonInheritingBannerSlug],
      },
      { space },
    );

    expect(await fetchDeleteImpact('Segment', segment)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 2, EmailTemplate: 2 },
      references: {},
    });
  });

  it('Segment: counts inherited templates broken at Org scope when a Space-only sibling component makes them healthy at Space scope', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization });
    const { entity: segment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );

    const segmentBannerSlug = `space-sibling-segment-banner-${nextFactorySequenceNumber()}`;
    const spaceOnlyBadgeSlug = `space-only-badge-${nextFactorySequenceNumber()}`;
    await saveEmailComponent({
      slug: segmentBannerSlug,
      ownerModel: 'Organization',
      organizationId: organization.id,
      inheritToSpaces: true,
      mjml: `<mj-text>${emailInSegmentBlock(segment.id)}</mj-text>`,
    });
    await saveEmailComponent({
      slug: spaceOnlyBadgeSlug,
      ownerModel: 'Space',
      organizationId: organization.id,
      spaceId: space.id,
      mjml: '<mj-text>Space badge</mj-text>',
    });
    await createEmailTemplate(
      {
        slug: `broken-org-healthy-space-component-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: wrapEmailMjml(
          `${componentTag(segmentBannerSlug)}${componentTag(spaceOnlyBadgeSlug)}`,
        ),
        componentSlugs: [segmentBannerSlug, spaceOnlyBadgeSlug],
      },
      { organization },
    );
    await createEmailTemplate(
      {
        slug: `broken-org-healthy-space-direct-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: wrapEmailMjml(
          `${emailInSegmentBlock(segment.id)}${componentTag(spaceOnlyBadgeSlug)}`,
        ),
        componentSlugs: [spaceOnlyBadgeSlug],
      },
      { organization },
    );

    expect(await fetchDeleteImpact('Segment', segment)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 2 },
      references: {},
    });
  });

  it('Artifact: counts removed permissions/versions, surviving ResourceBindings, omits excluded models, and matches reparentOrphanedArtifacts including cross-owner placements', async () => {
    const { entity: organizationA } = await createOrganization();
    const { entity: organizationB } = await createOrganization();
    const { entity: grantee } = await createUser();
    const rootA = await fetchOwnerRootArtifact({
      ownerModel: ArtifactOwnerModel.Organization,
      organizationId: organizationA.id,
      spaceId: null,
      userId: null,
    });

    const { entity: folderA } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    const { entity: otherFolderA } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    const { entity: folderB } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationB },
    );
    await createArtifactPlacement({ containerArtifactId: rootA.id, artifactId: folderA.id });
    await createArtifactPlacement({ containerArtifactId: rootA.id, artifactId: otherFolderA.id });

    const { entity: onlyHere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    await createArtifactPlacement({ containerArtifactId: folderA.id, artifactId: onlyHere.id });

    const { entity: alsoElsewhere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    await createArtifactPlacement({
      containerArtifactId: folderA.id,
      artifactId: alsoElsewhere.id,
    });
    await createArtifactPlacement({
      containerArtifactId: otherFolderA.id,
      artifactId: alsoElsewhere.id,
    });

    const { entity: crossOwnerElsewhere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    await createArtifactPlacement({
      containerArtifactId: folderA.id,
      artifactId: crossOwnerElsewhere.id,
    });
    await createArtifactPlacement({
      containerArtifactId: folderB.id,
      artifactId: crossOwnerElsewhere.id,
    });

    await createArtifactPermission({
      artifactId: folderA.id,
      granteeModel: 'User',
      granteeUserId: grantee.id,
      role: Role.viewer,
    });
    await createFileVersion({}, { artifact: folderA });
    await createResourceBinding({
      ownerModel: 'Organization',
      organizationId: organizationB.id,
      sourceModel: 'Artifact',
      sourceArtifactId: folderA.id,
      targetModel: null,
      bindingType: null,
    });

    const [impact, reparentedCount] = await Promise.all([
      fetchDeleteImpact('Artifact', folderA),
      fetchReparentedArtifactCount(folderA),
    ]);

    expect(impact).toEqual({
      removed: { ArtifactPermission: 1, FileVersion: 1 },
      closed: {},
      degraded: {},
      references: { ResourceBinding: 1 },
    });
    expect(reparentedCount).toBe(2);

    await db.artifact.update({ where: { id: folderA.id }, data: { deletedAt: new Date() } });
    const rootChildren = await db.artifactPlacement.findMany({
      where: {
        containerArtifactId: rootA.id,
        artifactId: { in: [onlyHere.id, alsoElsewhere.id, crossOwnerElsewhere.id] },
      },
    });
    expect(rootChildren.map((row) => row.artifactId).sort()).toEqual(
      [onlyHere.id, crossOwnerElsewhere.id].sort(),
    );
  });

  it('OrganizationUser: excludes memberSelfGrant from surviving Entitlement references', async () => {
    const { entity: member } = await createOrganizationUser({ role: Role.member });
    const impact = await fetchDeleteImpact('OrganizationUser', member);
    expect(impact.references.Entitlement).toBeUndefined();
  });

  it('fetchRowsToClose preserves first-match categorization when an earlier case yields null', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: user } = await createUser();
    const { entity: draftInquiry } = await createInquiry({
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: organization.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: user.id,
      status: InquiryStatus.draft,
    });
    const { entity: sentInquiry } = await createInquiry({
      sourceModel: InquiryResourceModel.Organization,
      sourceOrganizationId: organization.id,
      targetModel: InquiryResourceModel.User,
      targetUserId: user.id,
      status: InquiryStatus.sent,
    });

    const ruleWithNullExclusion: CloseOnParentDeleteRule = {
      categorization: {
        cases: [
          {
            if: { field: 'status', operator: Operator.equals, value: InquiryStatus.draft },
            then: { value: null },
          },
          {
            if: { field: 'status', operator: Operator.notIn, value: inquiryTerminalStatuses },
            then: { value: inquiryCancellation },
          },
        ],
      },
    };

    const rows = await fetchRowsToClose(
      'Inquiry',
      { id: { in: [draftInquiry.id, sentInquiry.id] } },
      ruleWithNullExclusion,
    );
    expect(rows.map(({ row }) => row.id)).toEqual([sentInquiry.id]);
  });
});
