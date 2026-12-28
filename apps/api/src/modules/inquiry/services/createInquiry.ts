/**
 * @atlas
 * @kind service
 * @partOf feature:inquiry
 * @uses primitive:authz, infrastructure:prisma
 */
import type { z } from '@hono/zod-openapi';
import { db, type Prisma } from '@template/db';
import { InquiryStatus } from '@template/db/generated/client/enums';
import type { ValidatedContext } from '#/lib/context/validatedRequestData';
import { validatePseudoRecordsPermission } from '#/lib/permissions/validatePseudoRecordsPermission';
import { includeInquiryResponse } from '#/modules/inquiry/queries/inquiryIncludes';
import type {
  inquiryCreateBodySchema,
  inquiryCreateServerOwnedKeys,
} from '#/modules/inquiry/schemas/inquiryCreateBodySchema';
import { inquiryServices } from '#/modules/inquiry/services';
import type { InquirySourceFields } from '#/modules/inquiry/services/resolveInquirySource';
import { resolveInquiryTarget } from '#/modules/inquiry/services/resolveInquiryTarget';
import { sendInquiry } from '#/modules/inquiry/services/sendInquiry';
import { validateInquiryPreCreate } from '#/modules/inquiry/services/validateInquiryPreCreate';
import { validateInquiryTypeAcceptsSourceAndTargetModels } from '#/modules/inquiry/validations/validateInquiryTypeAcceptsSourceAndTargetModels';
import { validateInquiryTypeEnabled } from '#/modules/inquiry/validations/validateInquiryTypeEnabled';

type InquiryCreateBody = Omit<
  z.output<typeof inquiryCreateBodySchema>,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | (typeof inquiryCreateServerOwnedKeys)[number]
>;

export const createInquiry = async (
  c: ValidatedContext<'json', InquiryCreateBody>,
  source: InquirySourceFields,
) => {
  const { targetEmail: _targetEmail, status, ...body } = c.req.valid('json');

  const service = inquiryServices[body.type];
  validateInquiryTypeEnabled(service, body.type);
  const content = service.contentSchema.parse(body.content);
  validateInquiryTypeAcceptsSourceAndTargetModels(body.type, source.sourceModel, body.targetModel);
  const target = await resolveInquiryTarget(c);

  await validatePseudoRecordsPermission(
    c,
    'inquiry',
    [
      {
        id: '',
        type: body.type,
        content,
        ...source,
        ...target,
      },
    ],
    'send',
  );

  await validateInquiryPreCreate(service, body.type, source, target, content);

  return db.txn(async () => {
    const draft = await db.inquiry.create({
      data: {
        ...body,
        content: content as Prisma.InputJsonValue,
        ...source,
        ...target,
        status: InquiryStatus.draft,
      },
      include: includeInquiryResponse,
    });

    if (status === InquiryStatus.sent) return sendInquiry(c, draft);
    return draft;
  });
};
