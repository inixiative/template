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
import { fetchDeleteImpact } from '#/lib/deleteImpact/fetchDeleteImpact';
import { fetchOwnerRootArtifactOrThrow } from '#/modules/artifact/services/artifactOwner';
import { fetchReparentedArtifactCount } from '#/modules/artifact/services/fetchReparentedArtifactCount';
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

  it('Project: matches actual cascaded tombstones, canceled open inquiries, surviving entitlement anchors, and degraded rules', async () => {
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

    // One open inquiry (canceled) and one terminal inquiry (untouched).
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

    // Surviving external Token anchored at the Project AND a rule-bearing Entitlement referencing the Project by id.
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

    const preview = await fetchDeleteImpact('Project', project);
    expect(preview).toEqual({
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

    // Run the real delete and verify exact parity with committed DB state.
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

    expect(tombstonedProjectIntegrations).toBe(preview.removed.ProjectIntegration);
    expect(tombstonedResources).toBe(preview.removed.ProjectIntegrationResource);
    expect(tombstonedSettings).toBe(preview.removed.Setting);
    expect(tombstonedTagAttachments).toBe(preview.removed.TagAttachment);
    expect(openAfter.status).toBe(InquiryStatus.canceled);
    expect(closedAfter.status).toBe(InquiryStatus.denied);
    expect(grantAfter.sourceDeletedAt).toEqual(deletedAt);
    expect(degradedEdges[0]?.targetDeletedAt).toEqual(deletedAt);
  });

  it('Integration: deduplicates diamond ProjectIntegrationResource, handles Token -> Entitlement & WebhookSubscription, excludes internal WebhookEvent and dying entitlements from references', async () => {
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
    // Diamond: reachable via BOTH IntegrationResource and ProjectIntegration.
    await createProjectIntegrationResource(
      {},
      { project, integrationResource, projectIntegration },
    );

    // Token owned by Integration (SKIP_REVIVE) with its own Entitlement, plus direct Integration Entitlement.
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
      },
    ]);

    // Surviving external Token anchored at Integration (must count in references, not removed).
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

    // Hard-deleted WebhookSubscription + internal WebhookEvent (excluded from removed).
    const { entity: webhookSub } = await createWebhookSubscription(
      {
        ownerModel: 'Organization',
        resourceModel: 'CustomerRelationship',
        integrationId: integration.id,
      },
      { organization },
    );
    await createWebhookEvent({}, { webhookSubscription: webhookSub });

    // Two-party Inquiry between Integration and its own Token (must count once, not twice) + one to external User.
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

    const preview = await fetchDeleteImpact('Integration', integration);
    expect(preview).toEqual({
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
    expect(await db.webhookSubscription.count({ where: { id: webhookSub.id } })).toBe(0);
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

  it('Segment: walks transitive Segment -> Segment -> EmailTemplate, deduplicates diamonds, subtracts already-degraded sources, and stops Entitlement propagation after Hop 1', async () => {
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

    // Healthy chain + diamond: B -> A, C -> (A AND B).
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

    // Healthy EmailTemplate referencing Segment C (transitively degraded via C -> B -> A).
    await createEmailTemplate(
      {
        slug: `promo-${nextFactorySequenceNumber()}`,
        ownerModel: 'Space',
        mjml: wrapEmailMjml(emailInSegmentBlock(segmentC.id)),
      },
      { space },
    );

    // Pre-existing dead Segment -> Segment D (already degraded) + EmailTemplate referencing D (already degraded).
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
    await db.segment.update({ where: { id: deadTarget.id }, data: { deletedAt: new Date() } });

    // Entitlement Hop 1 (directly references Segment A -> degraded) vs Hop 2 (references Segment B -> NOT degraded).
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

    const preview = await fetchDeleteImpact('Segment', segmentA);
    expect(preview).toEqual({
      removed: { SegmentMember: 1 },
      closed: {},
      degraded: { EmailTemplate: 1, Entitlement: 1, Segment: 2 },
      references: {},
    });

    // Delete Segment A and verify B & C actually become degraded while alreadyDegradedSegment was already degraded.
    await db.segment.update({ where: { id: segmentA.id }, data: { deletedAt: new Date() } });
    const states = await segmentRuleStates([segmentB, segmentC, alreadyDegradedSegment]);
    expect(states.get(segmentB.id)?.issues.length).toBeGreaterThan(0);
    expect(states.get(segmentC.id)?.issues.length).toBeGreaterThan(0);
  });

  it('Artifact: counts removed permissions/versions, surviving ResourceBindings, hides derived tables, and matches reparentOrphanedArtifacts including cross-owner placements', async () => {
    const { entity: orgA } = await createOrganization();
    const { entity: orgB } = await createOrganization();
    const { entity: grantee } = await createUser();
    const rootA = await fetchOwnerRootArtifactOrThrow({
      ownerModel: ArtifactOwnerModel.Organization,
      organizationId: orgA.id,
      spaceId: null,
      userId: null,
    });

    const { entity: box } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: orgA },
    );
    const { entity: otherFolderA } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: orgA },
    );
    const { entity: folderB } = await createArtifact(
      { kind: ArtifactKind.folder, ownerModel: ArtifactOwnerModel.Organization },
      { organization: orgB },
    );
    await createArtifactPlacement({ containerArtifactId: rootA.id, artifactId: box.id });
    await createArtifactPlacement({ containerArtifactId: rootA.id, artifactId: otherFolderA.id });

    // 1) onlyHere: placed only in box -> reparented to rootA.
    const { entity: onlyHere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: orgA },
    );
    await createArtifactPlacement({ containerArtifactId: box.id, artifactId: onlyHere.id });

    // 2) alsoElsewhere: placed in box AND otherFolderA (same owner) -> NOT reparented.
    const { entity: alsoElsewhere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: orgA },
    );
    await createArtifactPlacement({ containerArtifactId: box.id, artifactId: alsoElsewhere.id });
    await createArtifactPlacement({
      containerArtifactId: otherFolderA.id,
      artifactId: alsoElsewhere.id,
    });

    // 3) crossOwnerElsewhere: owned by orgA, placed in box AND folderB (different owner) -> reparented to rootA.
    const { entity: crossOwnerElsewhere } = await createArtifact(
      { kind: ArtifactKind.file, ownerModel: ArtifactOwnerModel.Organization },
      { organization: orgA },
    );
    await createArtifactPlacement({
      containerArtifactId: box.id,
      artifactId: crossOwnerElsewhere.id,
    });
    await createArtifactPlacement({
      containerArtifactId: folderB.id,
      artifactId: crossOwnerElsewhere.id,
    });

    // Permission, FileVersion, and surviving ResourceBinding on box.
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
      resourceOrganizationId: orgB.id,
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

    // Run real delete and verify exact reparented children in rootA.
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
});
