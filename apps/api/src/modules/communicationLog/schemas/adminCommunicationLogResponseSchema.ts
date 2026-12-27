/**
 * @atlas
 * @kind schema
 * @partOf feature:email, superadmin
 * @uses none
 */
import { CommunicationLogScalarSchema } from '@template/db';

export const ADMIN_COMMUNICATION_LOG_SELECT = {
  id: true,
  createdAt: true,
  sendKey: true,
  address: true,
  status: true,
  reasonCode: true,
  error: true,
} as const;

export const adminCommunicationLogResponseSchema = CommunicationLogScalarSchema.pick(
  ADMIN_COMMUNICATION_LOG_SELECT,
);
