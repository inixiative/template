/**
 * @atlas
 * @kind hook
 * @partOf feature:inquiry
 * @uses infrastructure:prisma
 */
import {
  db,
  type HookOptions,
  HookTiming,
  registerDbHook,
  wherePolymorphicPartyIsOneOf,
} from '@template/db';
import type { Entitlement, Inquiry, Prisma } from '@template/db/generated/client/client';
import { InquiryType } from '@template/db/generated/client/enums';
import { auditActorContext } from '@template/db/lib/auditActorContext';
import { chunk, groupBy, sortBy, uniqBy } from 'es-toolkit';
import { changedPairs, HOOK_FETCH_CHUNK_SIZE, UPDATE_ACTIONS } from '#/hooks/shared/hookRows';
import { isSoftDeleteTransition } from '#/hooks/shared/softDeleteTransition';
import { cancelInquiry } from '#/modules/inquiry/services/cancelInquiry';
import {
  type RequestableHolderModel,
  requestableHolderModels,
} from '#/modules/inquiry/services/changeEntitlements';
import type { ChangeEntitlementsContent } from '#/modules/inquiry/services/changeEntitlements/schema';
import { inquiryTerminalStatuses } from '#/modules/inquiry/validations/validateInquiryStatus';

type Row = Pick<Entitlement, 'id' | 'targetModel' | 'targetId' | 'deletedAt'>;
type HeldRow = Omit<Row, 'targetModel' | 'targetId'> & {
  targetModel: RequestableHolderModel;
  targetId: string;
};

const isHeld = (row: Row): row is HeldRow =>
  row.targetId != null &&
  requestableHolderModels.some((holderModel) => holderModel === row.targetModel);

const holderKeyOf = ({ targetModel, targetId }: Pick<Inquiry, 'targetModel' | 'targetId'>) =>
  `${targetModel}:${targetId}`;

const removedNow = (options: HookOptions): Row[] =>
  changedPairs(options).flatMap(({ previous, result }) =>
    previous && result && isSoftDeleteTransition(previous, result)
      ? [result as unknown as Row]
      : [],
  );

const fetchOpenChangeRequests = async (
  holders: Array<{ model: RequestableHolderModel; id: string }>,
  resolving: string | null,
): Promise<Inquiry[]> => {
  const requests: Inquiry[] = [];
  for (const holderChunk of chunk(holders, HOOK_FETCH_CHUNK_SIZE)) {
    requests.push(
      ...(await db.inquiry.findMany({
        where: {
          type: InquiryType.changeEntitlements,
          status: { notIn: inquiryTerminalStatuses },
          ...wherePolymorphicPartyIsOneOf('Inquiry', 'targetModel', holderChunk),
          ...(resolving ? { id: { not: resolving } } : {}),
        },
      })),
    );
  }
  return sortBy(requests, [(item) => item.id]);
};

/**
 * A row that is gone leaves every open request to change its holder's entitlements: it drops out
 * of each request's `remove`, as its own audited update, and a request left asking for nothing is
 * canceled (Aron, 2026-11-16). The request being approved is not touched; it records what was asked.
 */
export const registerEntitlementChangeRequestsHook = () => {
  registerDbHook(
    'inquiry:dropRemovedEntitlements',
    ['Entitlement'],
    HookTiming.after,
    UPDATE_ACTIONS,
    async (options: HookOptions) => {
      const removed = removedNow(options).filter(isHeld);
      if (!removed.length) return;
      const resolving = auditActorContext.currentActor()?.sourceInquiryId ?? null;

      const removedByHolder = groupBy(removed, holderKeyOf);
      const holders = uniqBy(removed, holderKeyOf).map(({ targetModel, targetId }) => ({
        model: targetModel,
        id: targetId,
      }));

      for (const request of await fetchOpenChangeRequests(holders, resolving)) {
        const gone = new Set((removedByHolder[holderKeyOf(request)] ?? []).map(({ id }) => id));
        const content = request.content as ChangeEntitlementsContent;
        const requested = content.remove ?? [];
        const remove = requested.filter((id) => !gone.has(id));
        if (remove.length === requested.length) continue;
        if (!remove.length && !content.add?.length) {
          await cancelInquiry(request);
          continue;
        }
        await db.inquiry.update({
          where: { id: request.id },
          data: { content: { ...content, remove } as Prisma.InputJsonValue },
        });
      }
    },
  );
};
