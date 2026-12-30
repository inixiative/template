/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { CommunicationLogScalarSchema } from '@template/db';

export const COMMUNICATION_LOG_READ_OMIT = {
  evaluatedMjml: true,
  variables: true,
  renderIssues: true,
} as const;

export const communicationLogReadResponseSchema = CommunicationLogScalarSchema.omit(
  COMMUNICATION_LOG_READ_OMIT,
);
