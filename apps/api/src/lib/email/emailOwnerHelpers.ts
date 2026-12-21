/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, polymorphicKeyColumns } from '@template/db';
import type { EmailComponent, EmailOwnerModel } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import type { Permix } from '@template/permissions/client';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';

export const emailOwnerLockKey = (
  owner: EmailOwnerRef,
): { ownerModel: string; ownerId: string } => {
  const ids = polymorphicKeyColumns('EmailTemplate', 'ownerModel', owner.ownerModel)
    .map((column) => owner[column as keyof EmailOwnerRef])
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
  return {
    ownerModel: owner.ownerModel,
    ownerId: ids.length ? ids.join(':') : owner.ownerModel,
  };
};

export const assertCanWriteComponents = async (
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

export type EmailLibraryRow<T extends { ownerModel: EmailOwnerModel }> = T & {
  ownership: 'own' | 'inherited';
};

export const tagEmailLibraryRows = <T extends { ownerModel: EmailOwnerModel }>(
  rows: T[],
  owner: EmailOwnerRef,
): EmailLibraryRow<T>[] =>
  rows.map((row) => ({
    ...row,
    ownership: row.ownerModel === owner.ownerModel ? 'own' : 'inherited',
  }));
