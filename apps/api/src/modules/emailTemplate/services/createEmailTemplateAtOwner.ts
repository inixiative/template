/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, infrastructure:redis, primitive:authz
 */

import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import { withOwnerLock } from '#/lib/locks/withOwnerLock';
import { resolveEmailTemplateKindAtOwnerOrThrow } from '#/modules/emailTemplate/services/resolveEmailTemplateKindAtOwnerOrThrow';
import {
  type EmailTemplateAtOwnerInput,
  emailOwnerLockKey,
  persistEmailTemplateAtOwner,
} from '#/modules/emailTemplate/services/saveEmailTemplateAtOwner';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';

export const createEmailTemplateAtOwner = async (
  owner: EmailOwnerRef,
  input: EmailTemplateAtOwnerInput,
  permix: Permix,
): Promise<EmailTemplate> => {
  const locale = input.locale ?? 'en';
  const preflightKind = await resolveEmailTemplateKindAtOwnerOrThrow(owner, { ...input, locale });
  await assertEmailTemplatePreflightPasses({ ...owner, ...input, locale, kind: preflightKind });

  return withOwnerLock(emailOwnerLockKey(owner), 'email', () =>
    db.txn(
      async () => {
        const existing = await db.emailTemplate.findFirst({
          where: { slug: input.slug, ...ownerWhere('EmailTemplate', { ...owner, locale }) },
          select: { id: true },
        });
        if (existing) throw makeError({ status: 409, message: 'An email already uses this slug' });
        return persistEmailTemplateAtOwner(owner, { ...input, locale }, permix);
      },
      { timeout: 30_000 },
    ),
  );
};
