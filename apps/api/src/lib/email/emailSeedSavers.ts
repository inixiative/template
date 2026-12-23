/**
 * @atlas
 * @kind service
 * @partOf feature:email, infrastructure:seed
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent } from '@template/db/generated/client/client';
import type { SeedSavers } from '@template/db/prisma/seed';
import { emailLensFor } from '@template/email/registry/emailLensFor';
import {
  ownerScopeOf,
  type SaveTemplateInput,
  saveComponents,
  saveEmailTemplate,
} from '@template/email/render';

export const emailSeedSavers: SeedSavers = {
  emailComponent: (record) => {
    const owner = ownerScopeOf(record as unknown as SaveTemplateInput);
    return db.txn(() =>
      saveComponents([record as unknown as EmailComponent], owner, emailLensFor(undefined, owner)),
    );
  },
  emailTemplate: (record) => saveEmailTemplate(record as unknown as SaveTemplateInput),
};
