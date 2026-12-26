import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { Space, User } from '@template/db/generated/client/client';
import {
  CommunicationChannel,
  CommunicationKind,
  CommunicationLogSenderModel,
  CommunicationStatus,
} from '@template/db/generated/client/enums';
import { createCommunicationLog } from '@template/db/test';

export const acmeEmailDomainRule = {
  field: 'customerUser.email',
  operator: Operator.endsWith,
  value: '@acme.test',
};

export const membersOf = (segmentId: string) => ({
  field: 'segmentMembers',
  arrayOperator: 'any',
  condition: { field: 'segment.id', operator: Operator.equals, value: segmentId },
});

export const segmentMemberCustomerRelationshipIds = async (segmentId: string): Promise<string[]> =>
  (await db.segmentMember.findMany({ where: { segmentId } }))
    .map((member) => member.customerRelationshipId)
    .sort();

export const createEmailFromSpace = (space: Space, recipient: User, daysAgo: number) =>
  createCommunicationLog({
    channel: CommunicationChannel.email,
    kind: CommunicationKind.marketing,
    status: CommunicationStatus.sent,
    senderModel: CommunicationLogSenderModel.Space,
    senderOrganizationId: space.organizationId,
    senderSpaceId: space.id,
    recipientUserId: recipient.id,
    sentAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
  });
