/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses infrastructure:prisma, primitive:appEvents
 */
import { db, type Prisma } from '@template/db';
import type { InquiryType } from '@template/db/generated/client/enums';
import { emitAppEvent } from '#/appEvents/emit';
import type { InquiryLifecycleStatus } from '#/appEvents/handlers/inquiry';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import type { InquiryWithIncludes } from '#/modules/inquiry/services/types';

export const commitInquiryTransition = async (
  inquiry: { id: string; type: InquiryType },
  status: InquiryLifecycleStatus,
  data: Omit<Prisma.InquiryUpdateInput, 'status'>,
): Promise<InquiryWithIncludes> => {
  await db.inquiry.update({
    where: { id: inquiry.id },
    data: { ...data, status },
  });

  // why: re-read after update so auditLogsAsSubject includes the after-hook row
  const updated = await db.inquiry.findUniqueOrThrow({
    where: { id: inquiry.id },
    include: includeInquiryResponse,
  });

  await emitAppEvent(`${inquiry.type}.${status}`, updated);
  return updated;
};
