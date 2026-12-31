/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import type { ModelName } from '@template/db/utils/modelNames';
import { recordFromKeys } from '@template/shared/utils/recordFromKeys';
import { uniq } from 'es-toolkit';

// ============================================================================
// POLYMORPHISM REGISTRY - Single source of truth for false polymorphism
// ============================================================================
// Used by:
// - DB constraints (packages/db/src/constraints/polymorphic.ts)
// - Validation hooks (apps/api/src/hooks/falsePolymorphism/)
// - Immutable fields (type fields are immutable)

// Special non-model values for ownership
type SpecialOwner = 'default' | 'admin' | 'platform' | 'url';

// Valid type values in polymorphic fields (strongly typed)
export type PolymorphicValue = ModelName | SpecialOwner;

export type PolymorphicAxis = {
  field: string; // e.g., 'customerModel', 'ownerModel'
  fkMap: Partial<Record<PolymorphicValue, readonly string[]>>; // typeValue → required FK fields
  nullable?: boolean; // when true, null discriminator requires all axis FKs to be null
  dualPolymorphismId?: string; // the plain column holding the one id the set typed FK points at
  injectAncestorOwnerColumns?: true;
};

export type PolymorphicConfig = {
  axes: readonly PolymorphicAxis[];
};

// ============================================================================
// FLEXIBLE REFERENCES - Can reference models directly or via false polymorphism
// ============================================================================

// Reference to a model via its false polymorphic relationship
export type FalsePolymorphismRef = {
  model: ModelName; // The polymorphic model (e.g., CustomerRelationship)
  axis: string; // Which axis (e.g., customerModel, providerModel)
  value: string; // The type value (e.g., User, Organization, Space)
};

// Flexible reference: either a direct model name or a false polymorphism reference
export type FlexibleRef = ModelName | FalsePolymorphismRef;

// Type guard
export const isFalsePolymorphismRef = (ref: FlexibleRef): ref is FalsePolymorphismRef =>
  typeof ref === 'object' && 'model' in ref;

export const PolymorphismRegistry = {
  Token: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          Organization: ['organizationId'],
          OrganizationUser: ['organizationId', 'userId'],
          Space: ['organizationId', 'spaceId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
          Integration: ['integrationId'],
        },
      },
    ],
  },

  Contact: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          Organization: ['organizationId'],
          Space: ['spaceId'],
        },
      },
    ],
  },

  Integration: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },

  IntegrationFamily: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },

  TagAttachment: {
    axes: [
      {
        field: 'resourceModel',
        fkMap: {
          User: ['resourceUserId'],
          Organization: ['resourceOrganizationId'],
          Space: ['resourceSpaceId'],
          Project: ['resourceProjectId'],
        },
      },
    ],
  },

  Project: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },

  Tag: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          platform: [],
          User: ['userId'],
          Organization: ['organizationId'],
          Space: ['spaceId'],
        },
      },
    ],
  },

  TagCategory: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          platform: [],
          User: ['userId'],
          Organization: ['organizationId'],
          Space: ['spaceId'],
        },
      },
    ],
  },

  WebhookSubscription: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          Organization: ['organizationId'],
          Space: ['spaceId'],
        },
      },
    ],
  },

  CustomerRelationship: {
    axes: [
      {
        field: 'customerModel',
        fkMap: {
          User: ['customerUserId'],
          Organization: ['customerOrganizationId'],
          Space: ['customerSpaceId'],
        },
      },
      {
        field: 'providerModel',
        fkMap: {
          User: ['providerUserId'],
          Organization: ['providerOrganizationId'],
          Space: ['providerSpaceId'],
        },
      },
    ],
  },

  RuleReference: {
    axes: [
      {
        field: 'sourceModel',
        dualPolymorphismId: 'sourceId',
        fkMap: {
          EmailTemplate: ['sourceEmailTemplateId'],
          EmailComponent: ['sourceEmailComponentId'],
          Segment: ['sourceSegmentId'],
          Entitlement: ['sourceEntitlementId'],
        },
      },
      {
        field: 'targetModel',
        dualPolymorphismId: 'targetId',
        fkMap: {
          Tag: ['targetTagId'],
          Organization: ['targetOrganizationId'],
          Space: ['targetSpaceId'],
          Segment: ['targetSegmentId'],
          User: ['targetUserId'],
          OrganizationUser: ['targetOrganizationUserId'],
          SpaceUser: ['targetSpaceUserId'],
          Integration: ['targetIntegrationId'],
          Project: ['targetProjectId'],
          Token: ['targetTokenId'],
          Contact: ['targetContactId'],
          SegmentMember: ['targetSegmentMemberId'],
          Inquiry: ['targetInquiryId'],
          Flow: ['targetFlowId'],
          AuthProvider: ['targetAuthProviderId'],
          WebhookSubscription: ['targetWebhookSubscriptionId'],
          IntegrationResource: ['targetIntegrationResourceId'],
          ProjectIntegrationResource: ['targetProjectIntegrationResourceId'],
          Setting: ['targetSettingId'],
          ProjectIntegration: ['targetProjectIntegrationId'],
          IntegrationFamily: ['targetIntegrationFamilyId'],
          Credential: ['targetCredentialId'],
          EmailTemplate: ['targetEmailTemplateId'],
          EmailComponent: ['targetEmailComponentId'],
        },
      },
    ],
  },

  Entitlement: {
    axes: [
      {
        field: 'sourceModel',
        dualPolymorphismId: 'sourceId',
        fkMap: {
          User: ['sourceUserId'],
          Organization: ['sourceOrganizationId'],
          OrganizationUser: ['sourceOrganizationId', 'sourceUserId'],
          Space: ['sourceSpaceId'],
          SpaceUser: ['sourceOrganizationId', 'sourceSpaceId', 'sourceUserId'],
          Integration: ['sourceIntegrationId'],
          Project: ['sourceProjectId'],
          Token: ['sourceTokenId'],
          Contact: ['sourceContactId'],
          Segment: ['sourceSegmentId'],
          SegmentMember: ['sourceSegmentMemberId'],
          EmailTemplate: ['sourceEmailTemplateId'],
          EmailComponent: ['sourceEmailComponentId'],
          Inquiry: ['sourceInquiryId'],
          Flow: ['sourceFlowId'],
          AuthProvider: ['sourceAuthProviderId'],
          WebhookSubscription: ['sourceWebhookSubscriptionId'],
          IntegrationResource: ['sourceIntegrationResourceId'],
          ProjectIntegrationResource: ['sourceProjectIntegrationResourceId'],
          Setting: ['sourceSettingId'],
          ProjectIntegration: ['sourceProjectIntegrationId'],
          IntegrationFamily: ['sourceIntegrationFamilyId'],
          Credential: ['sourceCredentialId'],
        },
      },
      {
        field: 'targetModel',
        dualPolymorphismId: 'targetId',
        fkMap: {
          Token: ['targetTokenId'],
          Integration: ['targetIntegrationId'],
          OrganizationUser: ['targetOrganizationId', 'targetUserId'],
          SpaceUser: ['targetOrganizationId', 'targetSpaceId', 'targetUserId'],
        },
      },
    ],
  },

  Inquiry: {
    axes: [
      {
        field: 'sourceModel',
        dualPolymorphismId: 'sourceId',
        fkMap: {
          admin: [],
          User: ['sourceUserId'],
          OrganizationUser: ['sourceOrganizationId', 'sourceUserId'],
          Organization: ['sourceOrganizationId'],
          Space: ['sourceOrganizationId', 'sourceSpaceId'],
          SpaceUser: ['sourceOrganizationId', 'sourceSpaceId', 'sourceUserId'],
          Integration: ['sourceIntegrationId'],
          Token: ['sourceTokenId'],
          Project: ['sourceProjectId'],
        },
        injectAncestorOwnerColumns: true,
      },
      {
        field: 'targetModel',
        dualPolymorphismId: 'targetId',
        fkMap: {
          admin: [],
          User: ['targetUserId'],
          OrganizationUser: ['targetOrganizationId', 'targetUserId'],
          Organization: ['targetOrganizationId'],
          Space: ['targetOrganizationId', 'targetSpaceId'],
          SpaceUser: ['targetOrganizationId', 'targetSpaceId', 'targetUserId'],
          Integration: ['targetIntegrationId'],
          Token: ['targetTokenId'],
          Project: ['targetProjectId'],
        },
        injectAncestorOwnerColumns: true,
      },
    ],
  },

  EmailComponent: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          default: [],
          admin: [],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },

  EmailTemplate: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          default: [],
          admin: [],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },

  AuditLog: {
    axes: [
      {
        field: 'subjectModel',
        dualPolymorphismId: 'subjectId',
        fkMap: {
          User: ['subjectUserId'],
          Organization: ['subjectOrganizationId'],
          OrganizationUser: ['subjectOrganizationId', 'subjectUserId'],
          Space: ['subjectSpaceId'],
          SpaceUser: ['subjectOrganizationId', 'subjectSpaceId', 'subjectUserId'],
          Token: ['subjectTokenId'],
          AuthProvider: ['subjectAuthProviderId'],
          Inquiry: ['subjectInquiryId'],
          Account: ['subjectAccountId'],
          Session: ['subjectSessionId'],
          Verification: ['subjectVerificationId'],
          CronJob: ['subjectCronJobId'],
          EmailTemplate: ['subjectEmailTemplateId'],
          EmailComponent: ['subjectEmailComponentId'],
          CustomerRelationship: ['subjectCustomerRelationshipId'],
          Integration: ['subjectIntegrationId'],
          Segment: ['subjectSegmentId'],
          Entitlement: ['subjectEntitlementId'],
          Project: ['subjectProjectId'],
          IntegrationResource: ['subjectIntegrationResourceId'],
          ProjectIntegrationResource: ['subjectProjectIntegrationResourceId'],
          Setting: ['subjectSettingId'],
          ProjectIntegration: ['subjectProjectIntegrationId'],
          IntegrationFamily: ['subjectIntegrationFamilyId'],
          Artifact: ['subjectArtifactId'],
          ArtifactPlacement: ['subjectArtifactPlacementId'],
          ArtifactPermission: ['subjectArtifactPermissionId'],
          FileVersion: ['subjectFileVersionId'],
          ResourceBinding: ['subjectResourceBindingId'],
          TwoFactor: ['subjectTwoFactorId'],
          Passkey: ['subjectPasskeyId'],
        },
      },
    ],
  },

  Setting: {
    axes: [
      {
        field: 'resourceModel',
        dualPolymorphismId: 'resourceId',
        fkMap: {
          User: ['resourceUserId'],
          Organization: ['resourceOrganizationId'],
          OrganizationUser: ['resourceOrganizationId', 'resourceUserId'],
          Space: ['resourceOrganizationId', 'resourceSpaceId'],
          SpaceUser: ['resourceOrganizationId', 'resourceSpaceId', 'resourceUserId'],
          Project: ['resourceProjectId'],
          Integration: ['resourceIntegrationId'],
          ProjectIntegration: ['resourceProjectIntegrationId'],
          IntegrationFamily: ['resourceIntegrationFamilyId'],
        },
      },
    ],
  },

  Credential: {
    axes: [
      {
        field: 'resourceModel',
        dualPolymorphismId: 'resourceId',
        fkMap: {
          Integration: ['resourceIntegrationId'],
          IntegrationFamily: ['resourceIntegrationFamilyId'],
        },
      },
    ],
  },

  Segment: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          Organization: ['organizationId'],
          Space: ['spaceId'],
        },
      },
    ],
  },

  Artifact: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },

  ArtifactPermission: {
    axes: [
      {
        field: 'granteeModel',
        fkMap: {
          User: ['granteeUserId'],
          Organization: ['granteeOrganizationId'],
          Space: ['granteeSpaceId'],
          OrganizationUser: ['granteeOrganizationId', 'granteeUserId'],
          SpaceUser: ['granteeOrganizationId', 'granteeSpaceId', 'granteeUserId'],
          CustomerRelationship: ['granteeCustomerRelationshipId'],
        },
      },
    ],
  },

  ResourceBinding: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          User: ['userId'],
          OrganizationUser: ['organizationId', 'userId'],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
      { field: 'sourceModel', fkMap: { Artifact: ['sourceArtifactId'], url: [] } },
      {
        field: 'targetModel',
        nullable: true,
        fkMap: {
          User: ['targetUserId'],
          OrganizationUser: ['targetOrganizationId', 'targetUserId'],
          Organization: ['targetOrganizationId'],
          Space: ['targetOrganizationId', 'targetSpaceId'],
          SpaceUser: ['targetOrganizationId', 'targetSpaceId', 'targetUserId'],
          CustomerRelationship: ['targetCustomerRelationshipId'],
        },
      },
    ],
  },

  IntegrationRecord: {
    axes: [
      {
        field: 'recordModel',
        fkMap: {
          CustomerRelationship: ['recordCustomerRelationshipId'],
        },
      },
    ],
  },

  CommunicationLog: {
    axes: [
      {
        field: 'ownerModel',
        fkMap: {
          platform: [],
          admin: [],
          User: ['userId'],
          Organization: ['organizationId'],
          Space: ['organizationId', 'spaceId'],
          OrganizationUser: ['organizationId', 'userId'],
          SpaceUser: ['organizationId', 'spaceId', 'userId'],
        },
      },
    ],
  },
} as const satisfies Partial<Record<ModelName, PolymorphicConfig>>;

type StripModelSuffix<S extends string> = S extends `${infer Party}Model` ? Party : S;

export type PolymorphicPartyOf<M extends keyof typeof PolymorphismRegistry> = StripModelSuffix<
  (typeof PolymorphismRegistry)[M]['axes'][number]['field']
>;

export const polymorphicPartiesOf = <M extends keyof typeof PolymorphismRegistry>(
  model: M,
): readonly PolymorphicPartyOf<M>[] =>
  PolymorphismRegistry[model].axes.map((axis) =>
    axis.field.replace(/Model$/, ''),
  ) as PolymorphicPartyOf<M>[];

const polymorphicConfigs: Partial<Record<ModelName, PolymorphicConfig>> = PolymorphismRegistry;

// Helper to get config for a model
export const polymorphismConfigForModel = (model: ModelName): PolymorphicConfig | null =>
  polymorphicConfigs[model] ?? null;

export const polymorphicAxis = (model: ModelName, axisField: string): PolymorphicAxis => {
  const axis = polymorphismConfigForModel(model)?.axes.find(
    (candidate) => candidate.field === axisField,
  );
  if (!axis) throw new Error(`${model} has no false-polymorphic axis ${axisField}`);
  return axis;
};

/** Every FK column a party uses, across all its values, once each. */
export const partyFkColumns = (axis: PolymorphicAxis): string[] =>
  uniq(Object.values(axis.fkMap).flatMap((columns) => [...(columns ?? [])]));

/** Every FK column of a party, null: the base a writer sets one value's columns over. */
export const emptyPartyFkColumns = (axis: PolymorphicAxis): Record<string, null> =>
  recordFromKeys(partyFkColumns(axis), () => null);

/** Stable composite key for one polymorphic party of a record (e.g., `owner:Space:organizationId:o1:spaceId:s1`). */
export const polymorphicPartyKey = (
  axis: PolymorphicAxis,
  record: Record<string, unknown>,
): string | null => {
  const partyModel = record[axis.field];
  if (partyModel == null) {
    if (axis.nullable) return null;
    throw new Error(`Missing polymorphic discriminator ${axis.field}`);
  }
  if (typeof partyModel !== 'string' || !Object.hasOwn(axis.fkMap, partyModel)) {
    throw new Error(
      `Unknown polymorphic discriminator value '${String(partyModel)}' for ${axis.field}`,
    );
  }
  const party = axis.field.replace(/Model$/, '');
  const columns = axis.fkMap[partyModel as PolymorphicValue] ?? [];
  const parts: string[] = [party, partyModel];
  for (const column of columns) {
    const value = record[column];
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(
        `Missing required polymorphic column ${column} for ${axis.field}=${partyModel}`,
      );
    }
    parts.push(column, value);
  }
  return parts.join(':');
};
