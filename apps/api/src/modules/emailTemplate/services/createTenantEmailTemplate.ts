/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */

import { db } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { type EmailOwnerRef, ownerWhere } from '@template/email/render/owner';
import { makeError } from '#/lib/errors';
import {
  saveTenantEmailTemplate,
  type TenantEmailTemplateInput,
} from '#/modules/emailTemplate/services/saveTenantEmailTemplate';

export const createTenantEmailTemplate = (
  owner: EmailOwnerRef,
  input: TenantEmailTemplateInput,
): Promise<EmailTemplate> =>
  db.txn(
    async () => {
      const locale = input.locale ?? 'en';
      const existing = await db.emailTemplate.findFirst({
        where: { slug: input.slug, ...ownerWhere('EmailTemplate', { ...owner, locale }) },
        select: { id: true },
      });
      if (existing) throw makeError({ status: 409, message: 'An email already uses this slug' });
      return saveTenantEmailTemplate(owner, { ...input, locale });
    },
    { timeout: 30_000 },
  );
