/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { CommunicationLogScalarSchema } from '@template/db';

export const COMMUNICATION_LOG_READ_SELECT = {
  id: true,
  createdAt: true,
  sentAt: true,
  channel: true,
  kind: true,
  sendKey: true,
  address: true,
  status: true,
  reasonCode: true,
  error: true,
  emailTemplateId: true,
} as const;

export const communicationLogReadResponseSchema = CommunicationLogScalarSchema.pick(
  COMMUNICATION_LOG_READ_SELECT,
);
