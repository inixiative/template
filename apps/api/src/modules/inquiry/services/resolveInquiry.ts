/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db, type Prisma } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import type { Context } from 'hono';
import type { InquiryResolutionStatus } from '#/modules/inquiry/schemas/inquiryResolutionStatusSchema';
import { inquiryServices } from '#/modules/inquiry/services';
import { commitInquiryTransition } from '#/modules/inquiry/services/commitInquiryTransition';
import { computeExpiresAt } from '#/modules/inquiry/services/computeExpiresAt';
import { lockInquiryAtVersion } from '#/modules/inquiry/services/lockInquiryAtVersion';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { validateInquiryIsResolvable } from '#/modules/inquiry/validations/validateInquiryStatus';
import { validateInquiryTypeEnabled } from '#/modules/inquiry/validations/validateInquiryTypeEnabled';
import type { AppEnv } from '#/types/appEnv';

export const resolveInquiry = async (
  c: Context<AppEnv>,
  inquiry: Inquiry,
  status: InquiryResolutionStatus,
  resolutionData: Record<string, unknown>,
  expectedUpdatedAt?: Date,
  computedResolution: Record<string, unknown> = {},
) => {
  // why: attribute all resolution writes to this inquiry across audit and request hooks
  return auditActorContext.scope(
    { ...(auditActorContext.currentActor() ?? nullAuditActor), sourceInquiryId: inquiry.id },
    () =>
      db.txn(async () => {
        const fresh = await lockInquiryAtVersion(inquiry.id, expectedUpdatedAt);
        validateInquiryIsResolvable(fresh);

        const service = inquiryServices[fresh.type];
        if (status === InquiryStatus.approved) validateInquiryTypeEnabled(service, fresh.type);
        const response = service.resolutionInputSchema.parse(resolutionData);

        const resolutionHook = {
          [InquiryStatus.approved]: service.handleApprove,
          [InquiryStatus.denied]: service.handleDeny,
          [InquiryStatus.changesRequested]: service.handleChangesRequested,
        }[status];

        const extraResolution = resolutionHook
          ? ((await resolutionHook(
              c,
              fresh,
              service.contentSchema.parse(fresh.content),
              response,
            )) ?? {})
          : {};

        const expiresAt =
          status === InquiryStatus.changesRequested ? computeExpiresAt(fresh.type) : null;

        return commitInquiryTransition(fresh, status, {
          resolution: service.resolutionSchema.parse({
            ...response,
            ...computedResolution,
            ...extraResolution,
          }) as Prisma.InputJsonValue,
          expiresAt,
        });
      }),
  );
};
