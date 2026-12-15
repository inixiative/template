import { db, type Prisma } from '@template/db';
import {
  baseResolutionInputSchema,
  type CreateSpaceResolution,
  createSpaceResolutionSchema,
  type SpaceContent,
  spaceContentSchema,
} from '@template/shared/inquiry';
import { emitAppEvent } from '#/appEvents/emit';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import type { Inquiry, InquiryService } from '#/modules/inquiry/services/types';
import { validateSpaceSlugFree } from '#/modules/inquiry/validations/validateSpaceSlugFree';

type CreateSpaceContent = SpaceContent;

const validate = (inquiry: Partial<Inquiry>, content: CreateSpaceContent): Promise<void> =>
  validateSpaceSlugFree({
    organizationId: inquiry.sourceOrganizationId!,
    slug: content.slug,
    inquiryId: inquiry.id,
  });

export const createSpaceService: InquiryService<CreateSpaceContent, CreateSpaceResolution> = {
  contentSchema: spaceContentSchema,
  resolutionInputSchema: baseResolutionInputSchema,
  resolutionSchema: createSpaceResolutionSchema,
  defaultExpirationDays: 90,
  validate,
  autoApprove: async () => false,

  handleSend: async (_c, inquiry) => {
    await emitAppEvent('createSpace.sent', inquiry);
  },

  handleApprove: async (_c, inquiry, content, response) => {
    const space = await db.space.create({
      data: { ...content, organizationId: inquiry.sourceOrganizationId! },
    });
    const approved = await db.inquiry.update({
      where: { id: inquiry.id },
      data: {
        resolution: createSpaceResolutionSchema.parse({
          ...response,
          spaceId: space.id,
        }) as Prisma.InputJsonValue,
      },
      include: includeInquiryResponse,
    });
    await emitAppEvent('createSpace.approved', approved);
  },

  handleDeny: async (_c, inquiry) => {
    await emitAppEvent('createSpace.denied', inquiry);
  },

  handleChangesRequested: async (_c, inquiry) => {
    await emitAppEvent('createSpace.changesRequested', inquiry);
  },
};
