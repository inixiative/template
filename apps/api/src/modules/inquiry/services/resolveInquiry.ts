/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import type { Prisma } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import type { Context } from 'hono';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import type { InquiryResolutionStatus } from '#/modules/inquiry/schemas/inquiryResolutionStatusSchema';
import { inquiryServices } from '#/modules/inquiry/services';
import { computeExpiresAt } from '#/modules/inquiry/services/computeExpiresAt';
import { lockInquiryAtVersion } from '#/modules/inquiry/services/lockInquiryAtVersion';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { validateInquiryIsResolvable } from '#/modules/inquiry/validations/validateInquiryStatus';
import type { AppEnv } from '#/types/appEnv';

export const resolveInquiry = async (
  c: Context<AppEnv>,
  inquiry: Inquiry,
  status: InquiryResolutionStatus,
  resolutionData: Record<string, unknown>,
  expectedUpdatedAt?: Date,
) => {
  const db = c.get('db');

  // why: the resolving inquiry is known to every write below (audit attribution, the request hooks), with or without a request scope
  return auditActorContext.scope(
    { ...(auditActorContext.currentActor() ?? nullAuditActor), sourceInquiryId: inquiry.id },
    () =>
      db.txn(async () => {
        const fresh = await lockInquiryAtVersion(inquiry.id, expectedUpdatedAt);
        validateInquiryIsResolvable(fresh);

        const service = inquiryServices[fresh.type];
        const response = service.resolutionInputSchema.parse(resolutionData);
        const content = service.contentSchema.parse(fresh.content);

        const expiresAt =
          status === InquiryStatus.changesRequested ? computeExpiresAt(fresh.type) : null;

        const updated = await db.inquiry.update({
          where: { id: fresh.id },
          data: {
            status,
            resolution: service.resolutionSchema.parse(response) as Prisma.InputJsonValue,
            expiresAt,
          },
          include: includeInquiryResponse,
        });

        if (status === InquiryStatus.approved) {
          await service.handleApprove(c, updated, content, response);
        } else if (status === InquiryStatus.denied) {
          await service.handleDeny(c, updated, content, response);
        } else {
          await service.handleChangesRequested(c, updated, content, response);
        }

        // why: re-read after the status update and outcome step so auditLogsAsSubject includes the audit row written by the after-hook and any step-written resolution or relation updates
        return db.inquiry.findUniqueOrThrow({
          where: { id: fresh.id },
          include: includeInquiryResponse,
        });
      }),
  );
};
