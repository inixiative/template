import {
  type TransferSpaceContent,
  type TransferSpaceResolutionInput,
  transferSpaceContentSchema,
  transferSpaceResolutionInputSchema,
} from '@template/shared/inquiry';
import type { InquiryService } from '#/modules/inquiry/services/types';
import { transferSpace } from '#/modules/space/services/transferSpace';

export const transferSpaceService: InquiryService<
  TransferSpaceContent,
  TransferSpaceResolutionInput,
  TransferSpaceResolutionInput
> = {
  contentSchema: transferSpaceContentSchema,
  resolutionInputSchema: transferSpaceResolutionInputSchema,
  resolutionSchema: transferSpaceResolutionInputSchema,
  unique: 'untargeted',
  defaultExpirationDays: 30,
  autoApprove: async () => false,

  handleApprove: async (_c, inquiry, content, response) => {
    const moved = await transferSpace({
      spaceId: inquiry.sourceSpaceId!,
      organizationId: inquiry.targetOrganizationId!,
      slug: response.slug ?? content.slug,
    });
    return { slug: moved.slug };
  },
};
