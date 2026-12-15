/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { InquiryStatus } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import type { Context } from 'hono';
import { emitAppEvent } from '#/appEvents/emit';
import { makeError } from '#/lib/errors';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { inquiryServices } from '#/modules/inquiry/services';
import { computeExpiresAt } from '#/modules/inquiry/services/computeExpiresAt';
import { lockInquiryAtVersion } from '#/modules/inquiry/services/lockInquiryAtVersion';
import { resolveInquiry } from '#/modules/inquiry/services/resolveInquiry';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { validateInquiryIsSendable } from '#/modules/inquiry/validations/validateInquiryStatus';
import type { AppEnv } from '#/types/appEnv';

export const sendInquiry = async (
  c: Context<AppEnv>,
  inquiry: Inquiry,
  expectedUpdatedAt?: Date,
) => {
  const db = c.get('db');

  return auditActorContext.scope(
    { ...(auditActorContext.currentActor() ?? nullAuditActor), sourceInquiryId: inquiry.id },
    () =>
      db.txn(async () => {
        const fresh = await lockInquiryAtVersion(inquiry.id, expectedUpdatedAt);

        if (fresh.status === InquiryStatus.sent)
          return db.inquiry.findUniqueOrThrow({
            where: { id: fresh.id },
            include: includeInquiryResponse,
          });

        validateInquiryIsSendable(fresh);

        if (!fresh.targetModel)
          throw makeError({ status: 400, message: 'Target must be set before sending' });

        const service = inquiryServices[fresh.type];
        if (service.handleSend) {
          await service.handleSend(c, fresh, service.contentSchema.parse(fresh.content));
        }

        await db.inquiry.update({
          where: { id: fresh.id },
          data: {
            status: InquiryStatus.sent,
            sentAt: fresh.sentAt ?? new Date(),
            expiresAt: computeExpiresAt(fresh.type),
          },
        });

        // why: re-read after update so auditLogsAsSubject includes the after-hook row
        const sent = await db.inquiry.findUniqueOrThrow({
          where: { id: fresh.id },
          include: includeInquiryResponse,
        });

        await emitAppEvent(`${fresh.type}.sent`, sent);

        if (await service.autoApprove(sent)) {
          return resolveInquiry(
            c,
            sent,
            InquiryStatus.approved,
            sent.content as Record<string, unknown>,
            sent.updatedAt,
          );
        }

        return sent;
      }),
  );
};
