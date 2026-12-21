/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, infrastructure:redis, primitive:authz
 */

import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import { resolveEmailTemplateKindAtOwnerOrThrow } from '@template/email/validations/resolveEmailTemplateKindAtOwnerOrThrow';
import type { Permix } from '@template/permissions/client';
import { assertCanWriteEmailComponents } from '#/lib/email/assertCanWriteEmailComponents';
import { emailOwnerLockKey } from '#/lib/email/emailOwnerLockKey';
import { hydrateEmailRow } from '#/lib/email/hydrateEmailRows';
import { saveEmailTemplate } from '#/lib/email/saveEmailTemplate';
import { makeError } from '#/lib/errors';
import { withOwnerLock } from '#/lib/locks/withOwnerLock';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';

export type EmailTemplateAtOwnerInput = Pick<EmailTemplate, 'slug' | 'name' | 'subject' | 'mjml'> &
  Partial<Pick<EmailTemplate, 'locale' | 'kind' | 'inheritToSpaces'>>;

export const saveEmailTemplateAtOwner = async (
  owner: EmailOwnerRef,
  input: EmailTemplateAtOwnerInput,
  permix: Permix,
  mode: 'create' | 'update',
): Promise<EmailTemplate> => {
  const locale = input.locale ?? 'en';
  const normalized = { ...input, locale };

  // Run slow MJML compilation + preflight outside the owner lock and DB transaction.
  const preflightKind = await resolveEmailTemplateKindAtOwnerOrThrow(owner, normalized);
  await assertEmailTemplatePreflightPasses({ ...owner, ...normalized, kind: preflightKind });

  const template = await withOwnerLock(emailOwnerLockKey(owner), 'email', () =>
    db.txn(
      async () => {
        if (mode === 'create') {
          const existing = await db.emailTemplate.findFirst({
            where: { slug: normalized.slug, ...ownerWhere('EmailTemplate', { ...owner, locale }) },
          });
          if (existing)
            throw makeError({ status: 409, message: 'An email already uses this slug' });
        }
        const saved = await saveEmailTemplate(
          { ...normalized, ...owner },
          {
            assertCanWriteComponents: (components) =>
              assertCanWriteEmailComponents(permix, owner, components),
          },
        );
        return saved.template;
      },
      { timeout: 30_000 },
    ),
  );

  return hydrateEmailRow(template);
};
