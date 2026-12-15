import { db } from '@template/db';
import type { OrganizationUser } from '@template/db/generated/client/client';
import {
  baseResolutionInputSchema,
  type InviteOrganizationUserContent,
  inviteOrganizationUserContentSchema,
} from '@template/shared/inquiry';
import { emitAppEvent } from '#/appEvents/emit';
import { makeError } from '#/lib/errors';
import type { Inquiry, InquiryService } from '#/modules/inquiry/services/types';

export const inviteOrganizationUserService: InquiryService<InviteOrganizationUserContent> = {
  contentSchema: inviteOrganizationUserContentSchema,
  resolutionInputSchema: baseResolutionInputSchema,
  resolutionSchema: baseResolutionInputSchema,
  unique: 'targeted',
  defaultExpirationDays: 30,

  validate: async (inquiry: Partial<Inquiry>, _content: InviteOrganizationUserContent) => {
    const organizationId = inquiry.sourceOrganizationId!;
    const userId = inquiry.targetUserId!;

    const existing = await db.organizationUser.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (existing)
      throw makeError({ status: 409, message: 'User is already a member of this organization' });
  },

  autoApprove: async () => false,

  handleSend: async (_c, inquiry) => {
    await emitAppEvent('inviteOrganizationUser.sent', inquiry);
  },

  handleApprove: async (_c, inquiry, content) => {
    const organizationId = inquiry.sourceOrganizationId!;
    const userId = inquiry.targetUserId!;
    await db.txn(async () => {
      const [existing] = await db.withDeleted(() =>
        db.findForUpdate<OrganizationUser>(
          'OrganizationUser',
          { organizationId, userId },
          { upserting: true },
        ),
      );
      if (existing && !existing.deletedAt)
        throw makeError({ status: 409, message: 'User is already a member of this organization' });
      await db.withDeleted(() =>
        db.organizationUser.upsert({
          where: { organizationId_userId: { organizationId, userId } },
          create: { organizationId, userId, role: content.role },
          update: { role: content.role, deletedAt: null },
        }),
      );
    });
    await emitAppEvent('inviteOrganizationUser.approved', inquiry);
  },

  handleDeny: async (_c, inquiry) => {
    await emitAppEvent('inviteOrganizationUser.denied', inquiry);
  },

  handleChangesRequested: async (_c, inquiry) => {
    await emitAppEvent('inviteOrganizationUser.changesRequested', inquiry);
  },
};
