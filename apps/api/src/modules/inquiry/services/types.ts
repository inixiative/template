/**
 * @atlas
 * @kind service, type
 * @partOf feature:inquiry
 * @uses none
 */
import type { Prisma, PrismaBaseArgs } from '@template/db';
import type { BaseResolution } from '@template/shared/inquiry';
import type { Context } from 'hono';
import type { z } from 'zod';
import type { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import type { AppEnv } from '#/types/appEnv';

export type Inquiry = Prisma.InquiryGetPayload<PrismaBaseArgs>;

export type InquiryWithIncludes = Prisma.InquiryGetPayload<{
  include: typeof includeInquiryResponse;
}>;

export type InquiryService<
  TContent extends Record<string, unknown> = Record<string, unknown>,
  TResolution extends Record<string, unknown> = BaseResolution,
  TResolutionInput extends Record<string, unknown> = BaseResolution,
> = {
  contentSchema: z.ZodType<TContent>;
  resolutionInputSchema: z.ZodType<TResolutionInput>;
  resolutionSchema: z.ZodType<TResolution>;
  handleSend?(c: Context<AppEnv>, inquiry: InquiryWithIncludes, content: TContent): Promise<void>;
  handleApprove(
    c: Context<AppEnv>,
    inquiry: Inquiry,
    content: TContent,
    response: TResolutionInput,
  ): Promise<Partial<TResolution> | void>;
  handleDeny?(
    c: Context<AppEnv>,
    inquiry: Inquiry,
    content: TContent,
    response: TResolutionInput,
  ): Promise<Partial<TResolution> | void>;
  handleChangesRequested?(
    c: Context<AppEnv>,
    inquiry: Inquiry,
    content: TContent,
    response: TResolutionInput,
  ): Promise<Partial<TResolution> | void>;
  handleCancel?(c: Context<AppEnv>, inquiry: Inquiry, content: TContent): Promise<void>;
  validate?(inquiry: Partial<Inquiry>, content: TContent): Promise<void>;
  autoApprove(inquiry: Inquiry): Promise<boolean>;
  unique?: 'targeted' | 'untargeted';
  defaultExpirationDays?: number;
  // Optional: when redactUser scrubs a user's source/target on an inquiry,
  // call this to scrub PII inside `content` for this inquiry type. Probably
  // keyed off source/target model (different sources contain different
  // shapes). Out of scope for now — wire when an inquiry actually carries
  // PII that survives source-user redaction.
  // redact?(inquiry: Inquiry, content: TContent): TContent;
};
