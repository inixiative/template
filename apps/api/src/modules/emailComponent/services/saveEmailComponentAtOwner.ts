/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, infrastructure:redis, primitive:authz
 */
import { db, polymorphicOwnerIdentity } from '@template/db';
import type { EmailComponent } from '@template/db/generated/client/client';
import { hydrateEmailRow, saveEmailComponent } from '@template/email/render';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import { withOwnerLock } from '#/lib/locks/withOwnerLock';
import { validateEmailComponentWritePermissions } from '#/modules/emailComponent/validations/validateEmailComponentWritePermissions';

export type EmailComponentAtOwnerInput = Pick<EmailComponent, 'slug' | 'mjml'> &
  Partial<Pick<EmailComponent, 'locale' | 'inheritToSpaces'>>;

export const saveEmailComponentAtOwner = async (
  owner: EmailOwnerRef,
  input: EmailComponentAtOwnerInput,
  permix: Permix,
  mode: 'create' | 'update',
): Promise<EmailComponent> => {
  const locale = input.locale ?? 'en';
  const normalized = { ...input, locale };

  const component = await withOwnerLock(
    polymorphicOwnerIdentity('EmailComponent', owner),
    'email',
    () =>
      db.txn(
        async () => {
          if (mode === 'create') {
            const existing = await db.emailComponent.findFirst({
              where: {
                slug: normalized.slug,
                ...ownerWhere('EmailComponent', { ...owner, locale }),
              },
            });
            if (existing)
              throw makeError({ status: 409, message: 'A component already uses this slug' });
          }
          const saved = await saveEmailComponent(
            { ...normalized, ...owner },
            {
              assertCanWriteComponents: (components) =>
                validateEmailComponentWritePermissions(permix, owner, components),
            },
          );
          return saved.component;
        },
        { timeout: 30_000 },
      ),
  );

  return hydrateEmailRow(component);
};
