/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import type { Context } from 'hono';
import { emitAppEvent } from '#/appEvents/emit';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { inquiryServices } from '#/modules/inquiry/services';
import { inquiryCancellation } from '#/modules/inquiry/services/inquiryCancellation';
import { lockInquiryAtVersion } from '#/modules/inquiry/services/lockInquiryAtVersion';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { validateInquiryIsCancelable } from '#/modules/inquiry/validations/validateInquiryStatus';
import type { AppEnv } from '#/types/appEnv';

export const cancelInquiry = async (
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
        validateInquiryIsCancelable(fresh);

        const service = inquiryServices[fresh.type];
        if (service.handleCancel) {
          await service.handleCancel(c, fresh, service.contentSchema.parse(fresh.content));
        }

        await db.inquiry.update({
          where: { id: fresh.id },
          data: inquiryCancellation,
        });

        // why: re-read after update so auditLogsAsSubject includes the after-hook row
        const canceled = await db.inquiry.findUniqueOrThrow({
          where: { id: fresh.id },
          include: includeInquiryResponse,
        });

        await emitAppEvent(`${fresh.type}.canceled`, canceled);
        return canceled;
      }),
  );
};
