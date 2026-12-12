/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses none
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { assign } from 'lodash-es';

export type ActorSnapshot = { model: string; record: Record<string, unknown> };

export type AuditActor = {
  actorUserId: string | null;
  actorSpoofUserId: string | null;
  actorTokenId: string | null;
  actor: ActorSnapshot | null;
  actorJobName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  sourceInquiryId: string | null;
  integrationId: string | null;
};

export const nullAuditActor: AuditActor = {
  actorUserId: null,
  actorSpoofUserId: null,
  actorTokenId: null,
  actor: null,
  actorJobName: null,
  ipAddress: null,
  userAgent: null,
  sourceInquiryId: null,
  integrationId: null,
};

export const auditActorStore = new AsyncLocalStorage<{
  actor: AuditActor;
  includeDeleted: boolean;
}>();

const currentActor = (): AuditActor | null => auditActorStore.getStore()?.actor ?? null;
const includesDeleted = (): boolean => auditActorStore.getStore()?.includeDeleted ?? false;

// Visibility belongs to the callback. Copying an actor into an event must never copy it.
const runWithVisibility = <T>(
  includeDeleted: boolean,
  fn: () => T | Promise<T>,
): Promise<Awaited<T>> =>
  auditActorStore.run(
    { actor: { ...(currentActor() ?? nullAuditActor) }, includeDeleted },
    async (): Promise<Awaited<T>> => await fn(),
  );

export const auditActorContext = {
  // Await inside the store — a returned lazy thenable would otherwise execute after the scope exits.
  scope: <T>(actor: AuditActor, fn: () => T | PromiseLike<T>): Promise<T> =>
    auditActorStore.run({ actor, includeDeleted: includesDeleted() }, async () => await fn()),
  currentActor,
  extend: (partial: Partial<AuditActor>): void => {
    const current = currentActor();
    if (current) assign(current, partial);
  },
  includesDeleted,
  withDeleted: <T>(fn: () => T | Promise<T>) => runWithVisibility(true, fn),
  withoutDeleted: <T>(fn: () => T | Promise<T>) => runWithVisibility(false, fn),
};
