/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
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
