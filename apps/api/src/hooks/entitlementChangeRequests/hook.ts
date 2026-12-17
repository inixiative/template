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
  wherePolymorphicSideIsOneOf,
} from '@template/db';
import type { Entitlement, Inquiry, Prisma } from '@template/db/generated/client/client';
import { InquiryType } from '@template/db/generated/client/enums';
import { auditActorContext } from '@template/db/lib/auditActorContext';
import { chunk } from 'lodash-es';
import { changedPairs, HOOK_FETCH_CHUNK_SIZE, UPDATE_ACTIONS } from '#/hooks/shared/hookRows';
import { isSoftDeleteTransition } from '#/hooks/shared/softDeleteTransition';
import { cancelInquiry } from '#/modules/inquiry/services/cancelInquiry';
import { holderModels } from '#/modules/inquiry/services/changeEntitlements';
import type { ChangeEntitlementsContent } from '#/modules/inquiry/services/changeEntitlements/schema';
import { inquiryTerminalStatuses } from '#/modules/inquiry/validations/validateInquiryStatus';

type Row = Pick<Entitlement, 'id' | 'targetModel' | 'targetId' | 'deletedAt'>;
type HolderModel = (typeof holderModels)[number];

const holderKeyOf = (model: string, id: string | null): string => `${model}:${id}`;

const removedNow = (options: HookOptions): Row[] =>
  changedPairs(options).flatMap(({ previous, result }) =>
    previous && result && isSoftDeleteTransition(previous, result)
      ? [result as unknown as Row]
      : [],
  );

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
      const removed = removedNow(options);
      if (!removed.length) return;
      const resolving = auditActorContext.currentActor()?.sourceInquiryId ?? null;

      const goneByHolder = new Map<string, Set<string>>();
      const holders: Array<{ model: HolderModel; id: string }> = [];
      for (const row of removed) {
        const model = holderModels.find((holderModel) => holderModel === row.targetModel);
        if (!model || !row.targetId) continue;
        const holderKey = holderKeyOf(model, row.targetId);
        let gone = goneByHolder.get(holderKey);
        if (!gone) {
          gone = new Set();
          goneByHolder.set(holderKey, gone);
          holders.push({ model, id: row.targetId });
        }
        gone.add(row.id);
      }
      if (!holders.length) return;

      const requests: Inquiry[] = [];
      for (const holderChunk of chunk(holders, HOOK_FETCH_CHUNK_SIZE)) {
        requests.push(
          ...(await db.inquiry.findMany({
            where: {
              type: InquiryType.changeEntitlements,
              status: { notIn: inquiryTerminalStatuses },
              ...wherePolymorphicSideIsOneOf('Inquiry', 'targetModel', holderChunk),
              ...(resolving ? { id: { not: resolving } } : {}),
            },
            orderBy: { id: 'asc' },
          })),
        );
      }
      if (holders.length > HOOK_FETCH_CHUNK_SIZE) {
        requests.sort((a, b) => {
          if (a.id < b.id) return -1;
          return a.id > b.id ? 1 : 0;
        });
      }

      for (const request of requests) {
        const gone = goneByHolder.get(holderKeyOf(request.targetModel, request.targetId));
        if (!gone) continue;
        const content = request.content as ChangeEntitlementsContent;
        const remove = (content.remove ?? []).filter((id) => !gone.has(id));
        if (remove.length === (content.remove ?? []).length) continue;
        if (remove.length || content.add?.length) {
          await db.inquiry.update({
            where: { id: request.id },
            data: { content: { ...content, remove } as Prisma.InputJsonValue },
          });
        } else {
          await cancelInquiry(request);
        }
      }
    },
  );
};
