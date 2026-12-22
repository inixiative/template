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
import { fetchEmailComponentCandidateDependents } from '#/hooks/ruleReference/fetchEmailComponentCandidateDependents';
import {
  type CloseOnParentDeleteRule,
  fetchRowsToClose,
} from '#/hooks/softDeleteCascade/closeOnParentDelete';
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { fetchOwnerRootArtifactOrThrow } from '#/modules/artifact/services/artifactOwner';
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
    // Self-held entitlement whose `where` also names the integration: removed with holder, must NOT count in degraded or references.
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

  it('Segment: walks transitive Segment -> Segment -> EmailTemplate and EmailComponent -> EmailTemplate, deduplicates diamonds, subtracts already-degraded sources, and stops Entitlement propagation after Hop 1', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: otherOrganization } = await createOrganization();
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

    // Direct EmailTemplate referencing Segment C.
    await createEmailTemplate(
      {
        slug: `promo-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(emailInSegmentBlock(segmentC.id)),
      },
      { space },
    );

    // EmailComponent referencing Segment A, embedded in a Space template (affected) AND an unrelated org's template using its own healthy override of the same slug (unaffected).
    const badgeSlug = `badge-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: badgeSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}</mj-text>`,
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `component-consumer-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(`{{#component:${badgeSlug}}}{{/component:${badgeSlug}}}`),
        componentSlugs: [badgeSlug],
      },
      { space },
    );
    await createEmailComponent(
      {
        slug: badgeSlug,
        ownerModel: 'Organization',
        mjml: '<mj-text>Other org badge</mj-text>',
      },
      { organization: otherOrganization },
    );
    await createEmailTemplate(
      {
        slug: `other-org-consumer-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`{{#component:${badgeSlug}}}{{/component:${badgeSlug}}}`),
        componentSlugs: [badgeSlug],
      },
      { organization: otherOrganization },
    );

    // Pre-existing dead Segment -> already-degraded Segment, EmailTemplate, and EmailComponent + its template.
    const { entity: deadTarget } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailRule },
      { space },
    );
    const { entity: alreadyDegradedSegment } = await createSegment(
      {
        ownerModel: 'Space',
        conditions: { all: [inSegment(segmentA.id), inSegment(deadTarget.id)] },
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `stale-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(emailInSegmentBlock(alreadyDegradedSegment.id)),
      },
      { space },
    );
    const staleBadgeSlug = `stale-badge-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: staleBadgeSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}${emailInSegmentBlock(deadTarget.id)}</mj-text>`,
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `stale-component-consumer-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(`{{#component:${staleBadgeSlug}}}{{/component:${staleBadgeSlug}}}`),
        componentSlugs: [staleBadgeSlug],
      },
      { space },
    );
    await db.segment.update({ where: { id: deadTarget.id }, data: { deletedAt: new Date() } });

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
      degraded: { EmailComponent: 1, EmailTemplate: 2, Entitlement: 1, Segment: 2 },
      references: {},
    });

    await db.segment.update({ where: { id: segmentA.id }, data: { deletedAt: new Date() } });
    const states = await segmentRuleStates([segmentB, segmentC, alreadyDegradedSegment]);
    expect(states.get(segmentB.id)?.issues.length).toBeGreaterThan(0);
    expect(states.get(segmentC.id)?.issues.length).toBeGreaterThan(0);
  });

  it('Artifact: counts removed permissions/versions, surviving ResourceBindings, omits excluded models, and matches reparentOrphanedArtifacts including cross-owner placements', async () => {
    const { entity: organizationA } = await createOrganization();
    const { entity: organizationB } = await createOrganization();
    const { entity: grantee } = await createUser();
    const rootA = await fetchOwnerRootArtifactOrThrow({
      ownerModel: ArtifactOwnerModel.Organization,
      organizationId: organizationA.id,
      spaceId: null,
      userId: null,
    });

    const { entity: box } = await createArtifact(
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
    await createArtifactPlacement({ containerArtifactId: rootA.id, artifactId: box.id });
    await createArtifactPlacement({ containerArtifactId: rootA.id, artifactId: otherFolderA.id });

    const { entity: onlyHere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    await createArtifactPlacement({ containerArtifactId: box.id, artifactId: onlyHere.id });

    const { entity: alsoElsewhere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    await createArtifactPlacement({ containerArtifactId: box.id, artifactId: alsoElsewhere.id });
    await createArtifactPlacement({
      containerArtifactId: otherFolderA.id,
      artifactId: alsoElsewhere.id,
    });

    const { entity: crossOwnerElsewhere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: organizationA },
    );
    await createArtifactPlacement({
      containerArtifactId: box.id,
      artifactId: crossOwnerElsewhere.id,
    });
    await createArtifactPlacement({
      containerArtifactId: folderB.id,
      artifactId: crossOwnerElsewhere.id,
    });

    await createArtifactPermission({
      artifactId: box.id,
      granteeModel: 'User',
      granteeUserId: grantee.id,
      role: Role.viewer,
    });
    await createFileVersion({}, { artifact: box });
    await createResourceBinding({
      sourceModel: 'Artifact',
      sourceArtifactId: box.id,
      resourceModel: 'Organization',
      resourceOrganizationId: organizationB.id,
      bindingType: 'logo',
    });

    const [impact, reparentedCount] = await Promise.all([
      fetchDeleteImpact('Artifact', box),
      fetchReparentedArtifactCount(box),
    ]);

    expect(impact).toEqual({
      removed: { ArtifactPermission: 1, FileVersion: 1 },
      closed: {},
      degraded: {},
      references: { ResourceBinding: 1 },
    });
    expect(reparentedCount).toBe(2);

    await db.artifact.update({ where: { id: box.id }, data: { deletedAt: new Date() } });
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

  it('EmailComponent embeds: excludes templates already degraded via another component or nested intermediate, and resolves overrides in each template owner scope', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization });

    const { entity: segmentA } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );
    const { entity: deadSegment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );

    const oldSlug = `c-old-${nextFactorySequenceNumber()}`;
    const newSlug = `c-new-${nextFactorySequenceNumber()}`;
    const midSlug = `c-mid-${nextFactorySequenceNumber()}`;
    const leafSlug = `c-leaf-${nextFactorySequenceNumber()}`;
    const shieldedSlug = `c-shielded-${nextFactorySequenceNumber()}`;
    const cardSlug = `c-card-${nextFactorySequenceNumber()}`;
    const footerSlug = `c-footer-${nextFactorySequenceNumber()}`;

    await createEmailComponent(
      {
        slug: oldSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(deadSegment.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: newSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: leafSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: midSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(deadSegment.id)}</mj-text>{{#component:${leafSlug}}}{{/component:${leafSlug}}}`,
        componentSlugs: [leafSlug],
      },
      { organization },
    );

    // 1) Template embeds c-old (already degraded) AND c-new (names A) -> NOT newly degraded.
    await createEmailTemplate(
      {
        slug: `both-components-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(
          `{{#component:${oldSlug}}}{{/component:${oldSlug}}}{{#component:${newSlug}}}{{/component:${newSlug}}}`,
        ),
        componentSlugs: [oldSlug, newSlug],
      },
      { organization },
    );

    // 2) Template embeds mid (already degraded) -> leaf (names A) -> NOT newly degraded.
    await createEmailTemplate(
      {
        slug: `nested-stale-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`{{#component:${midSlug}}}{{/component:${midSlug}}}`),
        componentSlugs: [midSlug],
      },
      { organization },
    );

    // 3) Template names A directly AND embeds c-old (already degraded) -> NOT newly degraded.
    await createEmailTemplate(
      {
        slug: `direct-plus-stale-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(
          `${emailInSegmentBlock(segmentA.id)}{{#component:${oldSlug}}}{{/component:${oldSlug}}}`,
        ),
        componentSlugs: [oldSlug],
      },
      { organization },
    );

    // 4) Space override shields inherited Organization component naming A -> Space template NOT degraded.
    await createEmailComponent(
      {
        slug: shieldedSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}</mj-text>`,
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: shieldedSlug,
        ownerModel: 'Space',
        mjml: '<mj-text>Healthy Space override</mj-text>',
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `space-shielded-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(`{{#component:${shieldedSlug}}}{{/component:${shieldedSlug}}}`),
        componentSlugs: [shieldedSlug],
      },
      { space },
    );

    // 5) Inherited Org wrapper `card` embeds `footer`; Space overrides `footer` naming a Space segment -> Space template IS newly degraded.
    const { entity: spaceSegment } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailRule },
      { space },
    );
    await createEmailComponent(
      {
        slug: footerSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: '<mj-text>Healthy Org footer</mj-text>',
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: cardSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: `<mj-text>Card</mj-text>{{#component:${footerSlug}}}{{/component:${footerSlug}}}`,
        componentSlugs: [footerSlug],
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: footerSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>${emailInSegmentBlock(spaceSegment.id)}</mj-text>`,
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `space-via-org-card-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(`{{#component:${cardSlug}}}{{/component:${cardSlug}}}`),
        componentSlugs: [cardSlug],
      },
      { space },
    );

    await db.segment.update({ where: { id: deadSegment.id }, data: { deletedAt: new Date() } });

    // Deleting Organization segmentA:
    // Newly degraded components: c-new, c-leaf, org shieldedSlug (3).
    // Newly degraded templates: 0 (all 3 org templates already degraded via c-old/mid; space template shielded by Space override).
    expect(await fetchDeleteImpact('Segment', segmentA)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 3 },
      references: {},
    });

    // Deleting Space segment:
    // Newly degraded components: space footerSlug (1); org card stays healthy in Org scope.
    // Newly degraded templates: space-via-org-card (1), resolved through inherited Org card into Space footer.
    expect(await fetchDeleteImpact('Segment', spaceSegment)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 1 },
      references: {},
    });
  });

  it('EmailComponent embeds: tolerates missing and circular component references without throwing', async () => {
    const { entity: organization } = await createOrganization();
    const { entity: space } = await createSpace({}, { organization });

    // 1) Org component names segmentA and embeds a slug that does not exist anywhere.
    const { entity: segmentA } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );
    const missingSlug = `gone-${nextFactorySequenceNumber()}`;
    const brokenSlug = `broken-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: brokenSlug,
        ownerModel: 'Organization',
        mjml: `<mj-text>${emailInSegmentBlock(segmentA.id)}</mj-text>{{#component:${missingSlug}}}{{/component:${missingSlug}}}`,
        componentSlugs: [missingSlug],
      },
      { organization },
    );
    expect(await fetchDeleteImpact('Segment', segmentA)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1 },
      references: {},
    });

    // 2) Organization `card` embeds `footer` defined only at Space (healthy in Space scope, missing in Organization scope).
    const { entity: spaceSegment } = await createSegment(
      { ownerModel: 'Space', conditions: acmeEmailRule },
      { space },
    );
    const spaceOnlyFooterSlug = `space-only-footer-${nextFactorySequenceNumber()}`;
    const organizationCardSlug = `organization-card-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: organizationCardSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: `<mj-text>Card</mj-text>{{#component:${spaceOnlyFooterSlug}}}{{/component:${spaceOnlyFooterSlug}}}`,
        componentSlugs: [spaceOnlyFooterSlug],
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: spaceOnlyFooterSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>${emailInSegmentBlock(spaceSegment.id)}</mj-text>`,
      },
      { space },
    );
    await createEmailTemplate(
      {
        slug: `space-uses-organization-card-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(
          `{{#component:${organizationCardSlug}}}{{/component:${organizationCardSlug}}}`,
        ),
        componentSlugs: [organizationCardSlug],
      },
      { space },
    );
    expect(await fetchDeleteImpact('Segment', spaceSegment)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 1 },
      references: {},
    });

    // 3) Cross-scope circular reference: Organization `card` embeds `footer` and names cycleSegment; Space overrides `footer` to embed `card`.
    const { entity: cycleSegment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization },
    );
    const cycleCardSlug = `cycle-card-${nextFactorySequenceNumber()}`;
    const cycleFooterSlug = `cycle-footer-${nextFactorySequenceNumber()}`;
    await createEmailComponent(
      {
        slug: cycleFooterSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: '<mj-text>Organization footer</mj-text>',
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: cycleCardSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: `<mj-text>${emailInSegmentBlock(cycleSegment.id)}</mj-text>{{#component:${cycleFooterSlug}}}{{/component:${cycleFooterSlug}}}`,
        componentSlugs: [cycleFooterSlug],
      },
      { organization },
    );
    await createEmailComponent(
      {
        slug: cycleFooterSlug,
        ownerModel: 'Space',
        mjml: `<mj-text>Space footer</mj-text>{{#component:${cycleCardSlug}}}{{/component:${cycleCardSlug}}}`,
        componentSlugs: [cycleCardSlug],
      },
      { space },
    );
    expect(await fetchDeleteImpact('Segment', cycleSegment)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 2 },
      references: {},
    });
  });

  it('fetchEmailComponentCandidateDependents narrows owner scope across default wrappers without pulling unrelated tenants', async () => {
    const { entity: organizationA } = await createOrganization();
    const { entity: organizationB } = await createOrganization();
    const { entity: spaceA } = await createSpace({}, { organization: organizationA });

    // Case 1: Organization A overrides `footer`, `default/layout` embeds `footer`, both Organization A and Organization B templates embed `layout`.
    const { entity: organizationASegment } = await createSegment(
      { ownerModel: 'Organization', conditions: acmeEmailRule },
      { organization: organizationA },
    );
    const footerSlug = `shared-footer-${nextFactorySequenceNumber()}`;
    const layoutSlug = `shared-layout-${nextFactorySequenceNumber()}`;
    const { entity: defaultLayout } = await createEmailComponent({
      slug: layoutSlug,
      ownerModel: 'default',
      mjml: `<mj-text>Layout</mj-text>{{#component:${footerSlug}}}{{/component:${footerSlug}}}`,
      componentSlugs: [footerSlug],
    });
    const { entity: organizationAFooter } = await createEmailComponent(
      {
        slug: footerSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: `<mj-text>${emailInSegmentBlock(organizationASegment.id)}</mj-text>`,
      },
      { organization: organizationA },
    );
    const { entity: organizationATemplate } = await createEmailTemplate(
      {
        slug: `organization-a-uses-layout-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`{{#component:${layoutSlug}}}{{/component:${layoutSlug}}}`),
        componentSlugs: [layoutSlug],
      },
      { organization: organizationA },
    );
    const { entity: organizationBTemplate } = await createEmailTemplate(
      {
        slug: `organization-b-uses-layout-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`{{#component:${layoutSlug}}}{{/component:${layoutSlug}}}`),
        componentSlugs: [layoutSlug],
      },
      { organization: organizationB },
    );

    const organizationACandidates = await fetchEmailComponentCandidateDependents([
      organizationAFooter.id,
    ]);
    expect(organizationACandidates).toEqual([
      { model: 'EmailTemplate', id: organizationATemplate.id },
    ]);
    expect(organizationACandidates.some((c) => c.id === defaultLayout.id)).toBe(false);
    expect(organizationACandidates.some((c) => c.id === organizationBTemplate.id)).toBe(false);
    expect(await fetchDeleteImpact('Segment', organizationASegment)).toEqual({
      removed: {},
      closed: {},
      degraded: { EmailComponent: 1, EmailTemplate: 1 },
      references: {},
    });

    // Case 2: `default` seed component -> Organization A wrapper -> Space A template; Organization B has its own unrelated wrapper of the same slug.
    const defaultSeedSlug = `default-seed-${nextFactorySequenceNumber()}`;
    const wrapperSlug = `tenant-wrapper-${nextFactorySequenceNumber()}`;
    const { entity: defaultSeed } = await createEmailComponent({
      slug: defaultSeedSlug,
      ownerModel: 'default',
      mjml: '<mj-text>Default seed</mj-text>',
    });
    const { entity: organizationAWrapper } = await createEmailComponent(
      {
        slug: wrapperSlug,
        ownerModel: 'Organization',
        inheritToSpaces: true,
        mjml: `<mj-text>Organization A wrapper</mj-text>{{#component:${defaultSeedSlug}}}{{/component:${defaultSeedSlug}}}`,
        componentSlugs: [defaultSeedSlug],
      },
      { organization: organizationA },
    );
    await createEmailComponent(
      {
        slug: wrapperSlug,
        ownerModel: 'Organization',
        mjml: '<mj-text>Organization B healthy wrapper</mj-text>',
      },
      { organization: organizationB },
    );
    const { entity: spaceATemplate } = await createEmailTemplate(
      {
        slug: `space-a-uses-wrapper-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(`{{#component:${wrapperSlug}}}{{/component:${wrapperSlug}}}`),
        componentSlugs: [wrapperSlug],
      },
      { space: spaceA },
    );
    const { entity: organizationBWrapperTemplate } = await createEmailTemplate(
      {
        slug: `organization-b-uses-wrapper-${nextFactorySequenceNumber()}`,
        ownerModel: 'Organization',
        mjml: wrapEmailMjml(`{{#component:${wrapperSlug}}}{{/component:${wrapperSlug}}}`),
        componentSlugs: [wrapperSlug],
      },
      { organization: organizationB },
    );

    const defaultCandidates = await fetchEmailComponentCandidateDependents([defaultSeed.id]);
    expect(defaultCandidates).toContainEqual({
      model: 'EmailComponent',
      id: organizationAWrapper.id,
    });
    expect(defaultCandidates).toContainEqual({ model: 'EmailTemplate', id: spaceATemplate.id });
    expect(defaultCandidates.some((c) => c.id === organizationBWrapperTemplate.id)).toBe(false);
  });
});
