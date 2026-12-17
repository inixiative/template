/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { InquiryStatus } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import type { Context } from 'hono';
import { makeError } from '#/lib/errors';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import { inquiryServices } from '#/modules/inquiry/services';
import { cancelInquiry } from '#/modules/inquiry/services/cancelInquiry';
import { commitInquiryTransition } from '#/modules/inquiry/services/commitInquiryTransition';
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

        const sent = await commitInquiryTransition(fresh, InquiryStatus.sent, {
          sentAt: fresh.sentAt ?? new Date(),
          expiresAt: computeExpiresAt(fresh.type),
        });

        const automatic = await service.autoResolve(sent);
        if (!automatic) return sent;
        if (automatic.status === InquiryStatus.canceled) return cancelInquiry(sent, sent.updatedAt);

        return resolveInquiry(
          c,
          sent,
          automatic.status,
          automatic.resolution,
          sent.updatedAt,
          automatic.resolution,
        );
      }),
  );
};
