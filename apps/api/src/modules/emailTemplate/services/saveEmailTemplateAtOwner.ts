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
import { resolveEmailTemplateKindAtOwnerOrThrow } from '#/modules/emailTemplate/services/resolveEmailTemplateKindAtOwnerOrThrow';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';
import { assertNoOverrideIsPinnedToChangingKind } from '#/modules/emailTemplate/validations/assertNoOverrideIsPinnedToChangingKind';

export type EmailTemplateAtOwnerInput = Pick<EmailTemplate, 'slug' | 'name' | 'subject' | 'mjml'> &
  Partial<Pick<EmailTemplate, 'locale' | 'kind' | 'inheritToSpaces'>>;

export const saveEmailTemplateAtOwner = (
  owner: EmailOwnerRef,
  input: EmailTemplateAtOwnerInput,
): Promise<EmailTemplate> =>
  db.txn(
    async () => {
      const kind = await resolveEmailTemplateKindAtOwnerOrThrow(owner, input);
      await assertNoOverrideIsPinnedToChangingKind(owner, {
        slug: input.slug,
        locale: input.locale ?? 'en',
        kind,
      });
      await assertEmailTemplatePreflightPasses({ ...owner, ...input, kind });
      const { template } = await saveEmailTemplate({ ...input, kind, ...owner });
      return template;
    },
    { timeout: 30_000 },
  );
