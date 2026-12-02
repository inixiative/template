/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */

import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import type { EmailOwnerRef } from '@template/email/render/owner';
import { saveEmailTemplate } from '#/lib/email/saveEmailTemplate';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';

export type EmailTemplateAtOwnerInput = Pick<EmailTemplate, 'slug' | 'name' | 'subject' | 'mjml'> &
  Partial<Pick<EmailTemplate, 'locale' | 'kind' | 'inheritToSpaces'>>;

export const saveEmailTemplateAtOwner = (
  owner: EmailOwnerRef,
  input: EmailTemplateAtOwnerInput,
): Promise<EmailTemplate> =>
  db.txn(
    async () => {
      await assertEmailTemplatePreflightPasses({ ...owner, ...input });
      const { template } = await saveEmailTemplate({ ...input, ...owner });
      return template;
    },
    { timeout: 30_000 },
  );
