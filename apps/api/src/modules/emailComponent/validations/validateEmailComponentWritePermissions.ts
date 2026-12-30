/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:authz
 */
import { db } from '@template/db';
import type { EmailComponent } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import type { Permix } from '@template/permissions/client';
import { validatePseudoRecordPermission } from '#/lib/permissions/validatePseudoRecordsPermission';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';

export const validateEmailComponentWritePermissions = async (
  permix: Permix,
  owner: EmailOwnerRef,
  components: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
): Promise<void> => {
  for (const component of components) {
    const existing = await db.emailComponent.findFirst({
      where: {
        slug: component.slug,
        ...ownerWhere('EmailComponent', { ...owner, locale: component.locale }),
      },
    });
    if (existing) {
      await validateRecordPermission(permix, 'emailComponent', existing, 'manage');
    } else {
      await validatePseudoRecordPermission(
        permix,
        'emailComponent',
        { ...owner, slug: component.slug, locale: component.locale },
        'create',
      );
    }
  }
};
