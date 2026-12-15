/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, infrastructure:redis, primitive:authz
 */

import { db, polymorphicKeyColumns } from '@template/db';
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import type { Permix } from '@template/permissions/client';
import { saveEmailTemplate } from '#/lib/email/saveEmailTemplate';
import { makeError } from '#/lib/errors';
import { withOwnerLock } from '#/lib/locks/withOwnerLock';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { resolveEmailTemplateKindAtOwnerOrThrow } from '#/modules/emailTemplate/services/resolveEmailTemplateKindAtOwnerOrThrow';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';
import { assertNoOverrideIsPinnedToChangingKind } from '#/modules/emailTemplate/validations/assertNoOverrideIsPinnedToChangingKind';

export type EmailTemplateAtOwnerInput = Pick<EmailTemplate, 'slug' | 'name' | 'subject' | 'mjml'> &
  Partial<Pick<EmailTemplate, 'locale' | 'kind' | 'inheritToSpaces'>>;

const emailOwnerLockKey = (owner: EmailOwnerRef): { ownerModel: string; ownerId: string } => {
  const ids = polymorphicKeyColumns('EmailTemplate', 'ownerModel', owner.ownerModel)
    .map((column) => owner[column as keyof EmailOwnerRef])
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
  return {
    ownerModel: owner.ownerModel,
    ownerId: ids.length ? ids.join(':') : owner.ownerModel,
  };
};

const assertCanWriteComponents = async (
  permix: Permix,
  owner: EmailOwnerRef,
  components: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
): Promise<void> => {
  for (const component of components) {
    const existing = await db.withDeleted(() =>
      db.emailComponent.findFirst({
        where: {
          slug: component.slug,
          ...ownerWhere('EmailComponent', { ...owner, locale: component.locale }),
        },
      }),
    );
    if (existing) {
      await validateRecordPermission(permix, 'emailComponent', existing, 'manage');
    } else {
      await validateRecordPermission(permix, 'emailComponent', { id: '', ...owner }, 'create');
    }
  }
};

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

  return withOwnerLock(emailOwnerLockKey(owner), 'email', () =>
    db.txn(
      async () => {
        if (mode === 'create') {
          const existing = await db.emailTemplate.findFirst({
            where: { slug: normalized.slug, ...ownerWhere('EmailTemplate', { ...owner, locale }) },
            select: { id: true },
          });
          if (existing)
            throw makeError({ status: 409, message: 'An email already uses this slug' });
        }
        const kind = await resolveEmailTemplateKindAtOwnerOrThrow(owner, normalized);
        const { template } = await saveEmailTemplate(
          { ...normalized, kind, ...owner },
          {
            assertCanWriteComponents: (components) =>
              assertCanWriteComponents(permix, owner, components),
          },
        );
        await assertNoOverrideIsPinnedToChangingKind(template);
        return template;
      },
      { timeout: 30_000 },
    ),
  );
};
