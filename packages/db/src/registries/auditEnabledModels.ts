/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses none
 */
import { AuditSubjectModel } from '@template/db/generated/client/enums';

export const AUDIT_ENABLED_MODELS: AuditSubjectModel[] = [
  AuditSubjectModel.User,
  AuditSubjectModel.Organization,
  AuditSubjectModel.OrganizationUser,
  AuditSubjectModel.Space,
  AuditSubjectModel.SpaceUser,
  AuditSubjectModel.AuthProvider,
  AuditSubjectModel.Inquiry,
  AuditSubjectModel.CustomerRelationship,
  AuditSubjectModel.EmailTemplate,
  AuditSubjectModel.EmailComponent,
  AuditSubjectModel.Integration,
  AuditSubjectModel.Segment,
  AuditSubjectModel.Token,
  AuditSubjectModel.Entitlement,
  AuditSubjectModel.Project,
  AuditSubjectModel.IntegrationResource,
  AuditSubjectModel.ProjectIntegrationResource,
  AuditSubjectModel.Setting,
  AuditSubjectModel.ProjectIntegration,
  AuditSubjectModel.IntegrationFamily,
  AuditSubjectModel.Artifact,
  AuditSubjectModel.ArtifactPlacement,
  AuditSubjectModel.ArtifactPermission,
  AuditSubjectModel.FileVersion,
  AuditSubjectModel.TwoFactor,
  AuditSubjectModel.Passkey,
  AuditSubjectModel.BillingAccount,
  AuditSubjectModel.BillingResource,
  // Account, Session excluded — ephemeral auth state, hard-deleted on redact.
];

export const isAuditEnabled = (model: string): model is AuditSubjectModel =>
  AUDIT_ENABLED_MODELS.includes(model as AuditSubjectModel);
