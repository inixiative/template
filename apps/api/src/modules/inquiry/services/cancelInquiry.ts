/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import { inquiryServices } from '#/modules/inquiry/services';
import { commitInquiryTransition } from '#/modules/inquiry/services/commitInquiryTransition';
import { inquiryCancellation } from '#/modules/inquiry/services/inquiryCancellation';
import { lockInquiryAtVersion } from '#/modules/inquiry/services/lockInquiryAtVersion';
import type { Inquiry } from '#/modules/inquiry/services/types';
import { validateInquiryIsCancelable } from '#/modules/inquiry/validations/validateInquiryStatus';

export const cancelInquiry = async (inquiry: Inquiry, expectedUpdatedAt?: Date) =>
  auditActorContext.scope(
    { ...(auditActorContext.currentActor() ?? nullAuditActor), sourceInquiryId: inquiry.id },
    () =>
      db.txn(async () => {
        const fresh = await lockInquiryAtVersion(inquiry.id, expectedUpdatedAt);
        validateInquiryIsCancelable(fresh);

        const service = inquiryServices[fresh.type];
        if (service.handleCancel) {
          await service.handleCancel(fresh, service.contentSchema.parse(fresh.content));
        }

        return commitInquiryTransition(fresh, InquiryStatus.canceled, inquiryCancellation);
      }),
  );
