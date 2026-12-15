import {
  type ChangeEntitlementsApprovedPayload,
  changeEntitlementsApproved,
} from '#/appEvents/handlers/changeEntitlements/changeEntitlementsApproved';
import {
  type ChangeEntitlementsChangesRequestedPayload,
  changeEntitlementsChangesRequested,
} from '#/appEvents/handlers/changeEntitlements/changeEntitlementsChangesRequested';
import {
  type ChangeEntitlementsDeniedPayload,
  changeEntitlementsDenied,
} from '#/appEvents/handlers/changeEntitlements/changeEntitlementsDenied';
import {
  type ChangeEntitlementsSentPayload,
  changeEntitlementsSent,
} from '#/appEvents/handlers/changeEntitlements/changeEntitlementsSent';
import {
  type CommunicationOutcomeRecordedPayload,
  communicationOutcomeRecorded,
} from '#/appEvents/handlers/communication/communicationOutcomeRecorded';
import {
  type ContactCreatedPayload,
  contactCreated,
} from '#/appEvents/handlers/contact/contactCreated';
import {
  type ContactDeletedPayload,
  contactDeleted,
} from '#/appEvents/handlers/contact/contactDeleted';
import {
  type ContactUpdatedPayload,
  contactUpdated,
} from '#/appEvents/handlers/contact/contactUpdated';
import {
  type CreateSpaceApprovedPayload,
  createSpaceApproved,
} from '#/appEvents/handlers/createSpace/createSpaceApproved';
import {
  type CreateSpaceChangesRequestedPayload,
  createSpaceChangesRequested,
} from '#/appEvents/handlers/createSpace/createSpaceChangesRequested';
import {
  type CreateSpaceDeniedPayload,
  createSpaceDenied,
} from '#/appEvents/handlers/createSpace/createSpaceDenied';
import {
  type CreateSpaceSentPayload,
  createSpaceSent,
} from '#/appEvents/handlers/createSpace/createSpaceSent';
import {
  type CustomerRelationshipCreatedPayload,
  customerRelationshipCreated,
} from '#/appEvents/handlers/customerRelationship/customerRelationshipCreated';
import {
  type CustomerRelationshipSegmentsAddedPayload,
  customerRelationshipSegmentsAdded,
} from '#/appEvents/handlers/customerRelationship/customerRelationshipSegmentsAdded';
import {
  type CustomerRelationshipSegmentsRemovedPayload,
  customerRelationshipSegmentsRemoved,
} from '#/appEvents/handlers/customerRelationship/customerRelationshipSegmentsRemoved';
import {
  type InviteOrganizationUserApprovedPayload,
  inviteOrganizationUserApproved,
} from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserApproved';
import {
  type InviteOrganizationUserChangesRequestedPayload,
  inviteOrganizationUserChangesRequested,
} from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserChangesRequested';
import {
  type InviteOrganizationUserDeniedPayload,
  inviteOrganizationUserDenied,
} from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserDenied';
import {
  type InviteOrganizationUserSentPayload,
  inviteOrganizationUserSent,
} from '#/appEvents/handlers/inviteOrganizationUser/inviteOrganizationUserSent';
import {
  type OrganizationDeletedPayload,
  organizationDeleted,
} from '#/appEvents/handlers/organization/organizationDeleted';
import {
  type OrganizationUpdatedPayload,
  organizationUpdated,
} from '#/appEvents/handlers/organization/organizationUpdated';
import {
  type RollingCacheLeafStuckPayload,
  rollingCacheLeafStuck,
} from '#/appEvents/handlers/rollingCache/rollingCacheLeafStuck';
import {
  type RollingCacheRefreshedPayload,
  rollingCacheRefreshed,
} from '#/appEvents/handlers/rollingCache/rollingCacheRefreshed';
import {
  type SegmentCreatedPayload,
  segmentCreated,
} from '#/appEvents/handlers/segment/segmentCreated';
import {
  type SegmentDeletedPayload,
  segmentDeleted,
} from '#/appEvents/handlers/segment/segmentDeleted';
import {
  type SegmentMembersAddedPayload,
  segmentMembersAdded,
} from '#/appEvents/handlers/segment/segmentMembersAdded';
import {
  type SegmentMembersRemovedPayload,
  segmentMembersRemoved,
} from '#/appEvents/handlers/segment/segmentMembersRemoved';
import {
  type SegmentUpdatedPayload,
  segmentUpdated,
} from '#/appEvents/handlers/segment/segmentUpdated';
import { type SpaceDeletedPayload, spaceDeleted } from '#/appEvents/handlers/space/spaceDeleted';
import { type SpaceUpdatedPayload, spaceUpdated } from '#/appEvents/handlers/space/spaceUpdated';
import { type TagDeletedPayload, tagDeleted } from '#/appEvents/handlers/tag/tagDeleted';
import {
  type TagAttachmentCreatedPayload,
  tagAttachmentCreated,
} from '#/appEvents/handlers/tagAttachment/tagAttachmentCreated';
import {
  type TagAttachmentDeletedPayload,
  tagAttachmentDeleted,
} from '#/appEvents/handlers/tagAttachment/tagAttachmentDeleted';
import {
  type TransferArtifactApprovedPayload,
  transferArtifactApproved,
} from '#/appEvents/handlers/transferArtifact/transferArtifactApproved';
import {
  type TransferArtifactChangesRequestedPayload,
  transferArtifactChangesRequested,
} from '#/appEvents/handlers/transferArtifact/transferArtifactChangesRequested';
import {
  type TransferArtifactDeniedPayload,
  transferArtifactDenied,
} from '#/appEvents/handlers/transferArtifact/transferArtifactDenied';
import {
  type TransferArtifactSentPayload,
  transferArtifactSent,
} from '#/appEvents/handlers/transferArtifact/transferArtifactSent';
import {
  type TransferSpaceApprovedPayload,
  transferSpaceApproved,
} from '#/appEvents/handlers/transferSpace/transferSpaceApproved';
import {
  type TransferSpaceChangesRequestedPayload,
  transferSpaceChangesRequested,
} from '#/appEvents/handlers/transferSpace/transferSpaceChangesRequested';
import {
  type TransferSpaceDeniedPayload,
  transferSpaceDenied,
} from '#/appEvents/handlers/transferSpace/transferSpaceDenied';
import {
  type TransferSpaceSentPayload,
  transferSpaceSent,
} from '#/appEvents/handlers/transferSpace/transferSpaceSent';
import {
  type UpdateSpaceApprovedPayload,
  updateSpaceApproved,
} from '#/appEvents/handlers/updateSpace/updateSpaceApproved';
import {
  type UpdateSpaceChangesRequestedPayload,
  updateSpaceChangesRequested,
} from '#/appEvents/handlers/updateSpace/updateSpaceChangesRequested';
import {
  type UpdateSpaceDeniedPayload,
  updateSpaceDenied,
} from '#/appEvents/handlers/updateSpace/updateSpaceDenied';
import {
  type UpdateSpaceSentPayload,
  updateSpaceSent,
} from '#/appEvents/handlers/updateSpace/updateSpaceSent';
import { type UserCreatedPayload, userCreated } from '#/appEvents/handlers/user/userCreated';
import {
  type UserEmailVerifiedPayload,
  userEmailVerified,
} from '#/appEvents/handlers/user/userEmailVerified';
import {
  type UserPasswordResetRequestedPayload,
  userPasswordResetRequested,
} from '#/appEvents/handlers/user/userPasswordResetRequested';
import { type UserRedactedPayload, userRedacted } from '#/appEvents/handlers/user/userRedacted';
import { type UserUpdatedPayload, userUpdated } from '#/appEvents/handlers/user/userUpdated';
import {
  type UserVerificationRequestedPayload,
  userVerificationRequested,
} from '#/appEvents/handlers/user/userVerificationRequested';
import type { AppEventHandlerFn } from '#/appEvents/makeAppEvent';

export type AppEventPayloads = {
  'changeEntitlements.sent': ChangeEntitlementsSentPayload;
  'changeEntitlements.approved': ChangeEntitlementsApprovedPayload;
  'changeEntitlements.denied': ChangeEntitlementsDeniedPayload;
  'changeEntitlements.changesRequested': ChangeEntitlementsChangesRequestedPayload;
  'communication.outcomeRecorded': CommunicationOutcomeRecordedPayload;
  'contact.created': ContactCreatedPayload;
  'contact.updated': ContactUpdatedPayload;
  'contact.deleted': ContactDeletedPayload;
  'createSpace.sent': CreateSpaceSentPayload;
  'createSpace.approved': CreateSpaceApprovedPayload;
  'createSpace.denied': CreateSpaceDeniedPayload;
  'createSpace.changesRequested': CreateSpaceChangesRequestedPayload;
  'customerRelationship.created': CustomerRelationshipCreatedPayload;
  'customerRelationship.segmentsAdded': CustomerRelationshipSegmentsAddedPayload;
  'customerRelationship.segmentsRemoved': CustomerRelationshipSegmentsRemovedPayload;
  'inviteOrganizationUser.sent': InviteOrganizationUserSentPayload;
  'inviteOrganizationUser.approved': InviteOrganizationUserApprovedPayload;
  'inviteOrganizationUser.denied': InviteOrganizationUserDeniedPayload;
  'inviteOrganizationUser.changesRequested': InviteOrganizationUserChangesRequestedPayload;
  'organization.updated': OrganizationUpdatedPayload;
  'organization.deleted': OrganizationDeletedPayload;
  'rollingCache.leafStuck': RollingCacheLeafStuckPayload;
  'rollingCache.refreshed': RollingCacheRefreshedPayload;
  'segment.created': SegmentCreatedPayload;
  'segment.updated': SegmentUpdatedPayload;
  'segment.deleted': SegmentDeletedPayload;
  'segment.membersAdded': SegmentMembersAddedPayload;
  'segment.membersRemoved': SegmentMembersRemovedPayload;
  'space.updated': SpaceUpdatedPayload;
  'space.deleted': SpaceDeletedPayload;
  'tag.deleted': TagDeletedPayload;
  'tagAttachment.created': TagAttachmentCreatedPayload;
  'tagAttachment.deleted': TagAttachmentDeletedPayload;
  'transferArtifact.sent': TransferArtifactSentPayload;
  'transferArtifact.approved': TransferArtifactApprovedPayload;
  'transferArtifact.denied': TransferArtifactDeniedPayload;
  'transferArtifact.changesRequested': TransferArtifactChangesRequestedPayload;
  'transferSpace.sent': TransferSpaceSentPayload;
  'transferSpace.approved': TransferSpaceApprovedPayload;
  'transferSpace.denied': TransferSpaceDeniedPayload;
  'transferSpace.changesRequested': TransferSpaceChangesRequestedPayload;
  'updateSpace.sent': UpdateSpaceSentPayload;
  'updateSpace.approved': UpdateSpaceApprovedPayload;
  'updateSpace.denied': UpdateSpaceDeniedPayload;
  'updateSpace.changesRequested': UpdateSpaceChangesRequestedPayload;
  'user.created': UserCreatedPayload;
  'user.updated': UserUpdatedPayload;
  'user.redacted': UserRedactedPayload;
  'user.verificationRequested': UserVerificationRequestedPayload;
  'user.emailVerified': UserEmailVerifiedPayload;
  'user.passwordResetRequested': UserPasswordResetRequestedPayload;
};

export const AppEventName = {
  changeEntitlementsSent: 'changeEntitlements.sent',
  changeEntitlementsApproved: 'changeEntitlements.approved',
  changeEntitlementsDenied: 'changeEntitlements.denied',
  changeEntitlementsChangesRequested: 'changeEntitlements.changesRequested',
  communicationOutcomeRecorded: 'communication.outcomeRecorded',
  contactCreated: 'contact.created',
  contactUpdated: 'contact.updated',
  contactDeleted: 'contact.deleted',
  createSpaceSent: 'createSpace.sent',
  createSpaceApproved: 'createSpace.approved',
  createSpaceDenied: 'createSpace.denied',
  createSpaceChangesRequested: 'createSpace.changesRequested',
  customerRelationshipCreated: 'customerRelationship.created',
  customerRelationshipSegmentsAdded: 'customerRelationship.segmentsAdded',
  customerRelationshipSegmentsRemoved: 'customerRelationship.segmentsRemoved',
  inviteOrganizationUserSent: 'inviteOrganizationUser.sent',
  inviteOrganizationUserApproved: 'inviteOrganizationUser.approved',
  inviteOrganizationUserDenied: 'inviteOrganizationUser.denied',
  inviteOrganizationUserChangesRequested: 'inviteOrganizationUser.changesRequested',
  organizationUpdated: 'organization.updated',
  organizationDeleted: 'organization.deleted',
  rollingCacheLeafStuck: 'rollingCache.leafStuck',
  rollingCacheRefreshed: 'rollingCache.refreshed',
  segmentCreated: 'segment.created',
  segmentUpdated: 'segment.updated',
  segmentDeleted: 'segment.deleted',
  segmentMembersAdded: 'segment.membersAdded',
  segmentMembersRemoved: 'segment.membersRemoved',
  spaceUpdated: 'space.updated',
  spaceDeleted: 'space.deleted',
  tagDeleted: 'tag.deleted',
  tagAttachmentCreated: 'tagAttachment.created',
  tagAttachmentDeleted: 'tagAttachment.deleted',
  transferArtifactSent: 'transferArtifact.sent',
  transferArtifactApproved: 'transferArtifact.approved',
  transferArtifactDenied: 'transferArtifact.denied',
  transferArtifactChangesRequested: 'transferArtifact.changesRequested',
  transferSpaceSent: 'transferSpace.sent',
  transferSpaceApproved: 'transferSpace.approved',
  transferSpaceDenied: 'transferSpace.denied',
  transferSpaceChangesRequested: 'transferSpace.changesRequested',
  updateSpaceSent: 'updateSpace.sent',
  updateSpaceApproved: 'updateSpace.approved',
  updateSpaceDenied: 'updateSpace.denied',
  updateSpaceChangesRequested: 'updateSpace.changesRequested',
  userCreated: 'user.created',
  userUpdated: 'user.updated',
  userRedacted: 'user.redacted',
  userVerificationRequested: 'user.verificationRequested',
  userEmailVerified: 'user.emailVerified',
  userPasswordResetRequested: 'user.passwordResetRequested',
} as const;

export type AppEventName = (typeof AppEventName)[keyof typeof AppEventName];

export const appEventHandlers: Record<AppEventName, AppEventHandlerFn> = {
  'changeEntitlements.sent': changeEntitlementsSent,
  'changeEntitlements.approved': changeEntitlementsApproved,
  'changeEntitlements.denied': changeEntitlementsDenied,
  'changeEntitlements.changesRequested': changeEntitlementsChangesRequested,
  'communication.outcomeRecorded': communicationOutcomeRecorded,
  'contact.created': contactCreated,
  'contact.updated': contactUpdated,
  'contact.deleted': contactDeleted,
  'createSpace.sent': createSpaceSent,
  'createSpace.approved': createSpaceApproved,
  'createSpace.denied': createSpaceDenied,
  'createSpace.changesRequested': createSpaceChangesRequested,
  'customerRelationship.created': customerRelationshipCreated,
  'customerRelationship.segmentsAdded': customerRelationshipSegmentsAdded,
  'customerRelationship.segmentsRemoved': customerRelationshipSegmentsRemoved,
  'inviteOrganizationUser.sent': inviteOrganizationUserSent,
  'inviteOrganizationUser.approved': inviteOrganizationUserApproved,
  'inviteOrganizationUser.denied': inviteOrganizationUserDenied,
  'inviteOrganizationUser.changesRequested': inviteOrganizationUserChangesRequested,
  'organization.updated': organizationUpdated,
  'organization.deleted': organizationDeleted,
  'rollingCache.leafStuck': rollingCacheLeafStuck,
  'rollingCache.refreshed': rollingCacheRefreshed,
  'segment.created': segmentCreated,
  'segment.updated': segmentUpdated,
  'segment.deleted': segmentDeleted,
  'segment.membersAdded': segmentMembersAdded,
  'segment.membersRemoved': segmentMembersRemoved,
  'space.updated': spaceUpdated,
  'space.deleted': spaceDeleted,
  'tag.deleted': tagDeleted,
  'tagAttachment.created': tagAttachmentCreated,
  'tagAttachment.deleted': tagAttachmentDeleted,
  'transferArtifact.sent': transferArtifactSent,
  'transferArtifact.approved': transferArtifactApproved,
  'transferArtifact.denied': transferArtifactDenied,
  'transferArtifact.changesRequested': transferArtifactChangesRequested,
  'transferSpace.sent': transferSpaceSent,
  'transferSpace.approved': transferSpaceApproved,
  'transferSpace.denied': transferSpaceDenied,
  'transferSpace.changesRequested': transferSpaceChangesRequested,
  'updateSpace.sent': updateSpaceSent,
  'updateSpace.approved': updateSpaceApproved,
  'updateSpace.denied': updateSpaceDenied,
  'updateSpace.changesRequested': updateSpaceChangesRequested,
  'user.created': userCreated,
  'user.updated': userUpdated,
  'user.redacted': userRedacted,
  'user.verificationRequested': userVerificationRequested,
  'user.emailVerified': userEmailVerified,
  'user.passwordResetRequested': userPasswordResetRequested,
};
