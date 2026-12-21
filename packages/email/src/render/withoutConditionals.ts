/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { CommunicationKind } from '@template/db/generated/client/client';
import { visitTemplateBlocks } from '@template/email/render/conditionParser';

export const withoutConditionals = (mjml: string): string => {
  let out = '';
  visitTemplateBlocks<boolean>(
    mjml,
    {
      text: (text, { state: isNested }) => {
        if (!isNested) out += text;
      },
      branch: () => true,
      loop: () => true,
    },
    { bindings: new Map(), state: false },
  );
  return out;
};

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
