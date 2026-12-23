/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { CommunicationKind } from '@template/db/generated/client/client';
import { withoutConditionals } from '@template/email/render/withoutConditionals';

export const hasUnconditionalUnsubscribe = (composed: string): boolean =>
  withoutConditionals(composed).includes('{{system.unsubscribeUrl}}');

export const unconditionalUnsubscribeIssue = (
  template: { slug: string; kind?: CommunicationKind | null },
  composed: string,
): { path: string; message: string } | null => {
  if (!template.kind || template.kind === 'system' || hasUnconditionalUnsubscribe(composed)) {
    return null;
  }
  return {
    path: 'system.unsubscribeUrl',
    message: `Non-system email template "${template.slug}" must include an unconditional unsubscribe link {{system.unsubscribeUrl}}.`,
  };
};
