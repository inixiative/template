/**
 * @atlas
 * @kind validation
 * @partOf feature:inquiry
 * @uses primitive:errors
 */
import type { InquiryType } from '@template/db/generated/client/enums';
import { makeError } from '#/lib/errors';
import type { InquiryService } from '#/modules/inquiry/services/types';

export const validateInquiryTypeEnabled = (service: InquiryService, type: InquiryType): void => {
  if (service.disabled) {
    throw makeError({
      status: 422,
      message: `Inquiry type '${type}' is currently disabled`,
    });
  }
};
