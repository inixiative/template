import { describe, expect, it } from 'bun:test';
import { auditLogResponseSchema } from '#/modules/admin/auditLog/schemas/auditLogResponseSchema';

const baseAuditLog = {
  id: 'log-1',
  createdAt: new Date(),
  actorUserId: null,
  actorSpoofUserId: null,
  actorTokenId: null,
  actor: null,
  actorJobName: null,
  actorIntegrationId: null,
  ipAddress: null,
  userAgent: null,
  action: 'create' as const,
  subjectModel: 'User' as const,
  subjectId: null,
  before: null,
  after: null,
  changes: null,
  contextOrganizationId: null,
  contextSpaceId: null,
  contextUserId: null,
  sourceInquiryId: null,
  subjectOrganizationId: null,
  subjectSpaceId: null,
  subjectUserId: null,
  subjectAccountId: null,
  subjectSessionId: null,
  subjectVerificationId: null,
  subjectInquiryId: null,
  subjectTokenId: null,
  subjectAuthProviderId: null,
  subjectCronJobId: null,
  subjectEmailTemplateId: null,
  subjectEmailComponentId: null,
  subjectCustomerRelationshipId: null,
  subjectIntegrationId: null,
  subjectSegmentId: null,
  subjectEntitlementId: null,
  subjectProjectId: null,
  subjectIntegrationResourceId: null,
  subjectProjectIntegrationResourceId: null,
  subjectSettingId: null,
  subjectProjectIntegrationId: null,
  subjectIntegrationFamilyId: null,
  subjectArtifactId: null,
  subjectArtifactPlacementId: null,
  subjectArtifactPermissionId: null,
  subjectFileVersionId: null,
  subjectResourceBindingId: null,
  subjectTwoFactorId: null,
  subjectPasskeyId: null,
  componentVersions: null,
  actorUser: null,
  actorSpoofUser: null,
  actorToken: null,
  contextOrganization: null,
  contextSpace: null,
};

describe('auditLogResponseSchema', () => {
  describe('actorToken', () => {
    it('strips keyHash from actorToken and keeps the other token fields', () => {
      const payload = {
        ...baseAuditLog,
        actorToken: {
          id: 'tok-1',
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          name: 'My Token',
          keyHash: 'super-secret-hash',
          keyPrefix: 'tok_',
          ownerModel: 'User' as const,
          userId: 'user-1',
          organizationId: null,
          spaceId: null,
          integrationId: null,
          role: 'member' as const,
          full: false,
          rateLimitPerSecond: null,
          expiresAt: null,
          lastUsedAt: null,
          isActive: true,
        },
      };

      const result = auditLogResponseSchema.parse(payload);
      expect(result.actorToken).not.toHaveProperty('keyHash');
      expect(result.actorToken).toMatchObject({
        id: 'tok-1',
        name: 'My Token',
        keyPrefix: 'tok_',
        userId: 'user-1',
        isActive: true,
      });
    });

    it('allows null actorToken', () => {
      const result = auditLogResponseSchema.parse(baseAuditLog);
      expect(result.actorToken).toBeNull();
    });
  });

  it('strips tenantPermissionRules and jwtVersion from actorUser and tenant context rows', () => {
    const now = new Date();
    const result = auditLogResponseSchema.parse({
      ...baseAuditLog,
      actorUser: {
        id: 'user-1',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        email: 'a@example.com',
        emailVerified: true,
        name: 'Alice',
        displayName: null,
        displayImage: null,
        image: null,
        lastLoginAt: null,
        platformRole: 'user',
        twoFactorEnabled: false,
        jwtVersion: 4,
        tenantPermissionRules: { 'db:Contact': { read: true } },
      },
      contextOrganization: {
        id: 'org-1',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        name: 'Acme',
        slug: 'acme',
        tenantPermissionRules: { 'db:Contact': { read: true } },
      },
      contextSpace: {
        id: 'space-1',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        name: 'Alpha',
        slug: 'alpha',
        organizationId: 'org-1',
        primaryColor: null,
        protected: false,
        tenantPermissionRules: { 'db:Contact': { read: true } },
      },
    });

    expect(JSON.stringify(result)).not.toMatch(/tenantPermissionRules|jwtVersion/);
  });
});
