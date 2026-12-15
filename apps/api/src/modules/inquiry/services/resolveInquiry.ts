/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import type { Prisma } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import type { Context } from 'hono';
import { emitAppEvent } from '#/appEvents/emit';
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

  // why: attribute all resolution writes to this inquiry across audit and request hooks
  return auditActorContext.scope(
    { ...(auditActorContext.currentActor() ?? nullAuditActor), sourceInquiryId: inquiry.id },
    () =>
      db.txn(async () => {
        const fresh = await lockInquiryAtVersion(inquiry.id, expectedUpdatedAt);
        validateInquiryIsResolvable(fresh);

        const service = inquiryServices[fresh.type];
        const response = service.resolutionInputSchema.parse(resolutionData);
        const content = service.contentSchema.parse(fresh.content);

        const resolutionHook = {
          [InquiryStatus.approved]: service.handleApprove,
          [InquiryStatus.denied]: service.handleDeny,
          [InquiryStatus.changesRequested]: service.handleChangesRequested,
        }[status];

        const extraResolution = (await resolutionHook?.(c, fresh, content, response)) ?? {};

        const expiresAt =
          status === InquiryStatus.changesRequested ? computeExpiresAt(fresh.type) : null;

        await db.inquiry.update({
          where: { id: fresh.id },
          data: {
            status,
            resolution: service.resolutionSchema.parse({
              ...response,
              ...extraResolution,
            }) as Prisma.InputJsonValue,
            expiresAt,
          },
        });

        // why: re-read after update so auditLogsAsSubject includes the after-hook row
        const resolved = await db.inquiry.findUniqueOrThrow({
          where: { id: fresh.id },
          include: includeInquiryResponse,
        });

        await emitAppEvent(`${fresh.type}.${status}`, resolved);
        return resolved;
      }),
  );
};
