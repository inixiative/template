/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, infrastructure:redis, primitive:authz
 */

import { db } from '@template/db';
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import type { Permix } from '@template/permissions/client';
import { saveEmailTemplate } from '#/lib/email/saveEmailTemplate';
import { makeError } from '#/lib/errors';
import { withOwnerLock } from '#/lib/locks/withOwnerLock';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { resolveEmailTemplateKindAtOwnerOrThrow } from '#/modules/emailTemplate/services/resolveEmailTemplateKindAtOwnerOrThrow';
import { assertEmailTemplatePreflightPasses } from '#/modules/emailTemplate/validations/assertEmailTemplatePreflightPasses';
import { assertNoOverrideIsPinnedToChangingKind } from '#/modules/emailTemplate/validations/assertNoOverrideIsPinnedToChangingKind';

export type EmailTemplateAtOwnerInput = Pick<EmailTemplate, 'slug' | 'name' | 'subject' | 'mjml'> &
  Partial<Pick<EmailTemplate, 'locale' | 'kind' | 'inheritToSpaces'>>;

export const emailOwnerLockKey = (
  owner: EmailOwnerRef,
): { ownerModel: string; ownerId: string } => {
  const parts = [owner.organizationId, owner.spaceId, owner.userId].filter(Boolean);
  return {
    ownerModel: owner.ownerModel,
    ownerId: parts.length ? parts.join(':') : owner.ownerModel,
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
        select: { id: true },
      }),
    );
    const allowed = existing
      ? await holdsOnRecord(permix, 'emailComponent', existing, 'manage')
      : await holdsOnRecord(permix, 'emailComponent', { id: '', ...owner }, 'create');
    if (!allowed) throw makeError({ status: 403, message: 'Access denied' });
  }
};

export const persistEmailTemplateAtOwner = async (
  owner: EmailOwnerRef,
  input: EmailTemplateAtOwnerInput,
  permix: Permix,
): Promise<EmailTemplate> => {
  const kind = await resolveEmailTemplateKindAtOwnerOrThrow(owner, input);
  const { template } = await saveEmailTemplate(
    { ...input, kind, ...owner },
    {
      assertCanWriteComponents: (components) => assertCanWriteComponents(permix, owner, components),
    },
  );
  await assertNoOverrideIsPinnedToChangingKind(template);
  return template;
};

export const saveEmailTemplateAtOwner = async (
  owner: EmailOwnerRef,
  input: EmailTemplateAtOwnerInput,
  permix: Permix,
): Promise<EmailTemplate> => {
  // Run slow MJML compilation + preflight outside the owner lock and DB transaction.
  const preflightKind = await resolveEmailTemplateKindAtOwnerOrThrow(owner, input);
  await assertEmailTemplatePreflightPasses({ ...owner, ...input, kind: preflightKind });

  return withOwnerLock(emailOwnerLockKey(owner), 'email', () =>
    db.txn(() => persistEmailTemplateAtOwner(owner, input, permix), { timeout: 30_000 }),
  );
};
