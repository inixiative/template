/**
 * @atlas
 * @kind entrypoint
 * @partOf primitive:appEvents
 * @uses infrastructure:prisma, infrastructure:observability
 */
import { db } from '@template/db';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import {
  ConcurrencyType,
  minimumConcurrencyLimitFor,
  throwIfFailures,
} from '@template/shared/utils';
import {
  type AppEventEmission,
  type AppEventPayloads,
  appEventHandlers,
} from '#/appEvents/handlers';
import { observeRegistry } from '#/lib/observe';

export const emitAppEvents = async (emissions: AppEventEmission[]): Promise<void> => {
  const actor = auditActorContext.currentActor() ?? nullAuditActor;
  const events = emissions
    .filter(({ name }) => Object.hasOwn(appEventHandlers, name))
    .map(({ name, data }) => ({ id: Bun.randomUUIDv7(), name, actor, data }));
  if (!events.length) return;

  const recordAndDispatch = async (): Promise<void> => {
    const results = await db.parallel<unknown>(
      [
        () => observeRegistry.broadcast((adapter) => adapter.record(events)),
        ...events.map((event) => () => appEventHandlers[event.name](event)),
      ],
      {
        resolution: 'allSettled',
        concurrency: minimumConcurrencyLimitFor([ConcurrencyType.appEvent, ConcurrencyType.db]),
      },
    );
    throwIfFailures(
      'app event group failed',
      results.filter((result) => result.status === 'rejected').map((result) => result.reason),
    );
  };

  if (db.isInTxn()) return db.onCommit(recordAndDispatch);
  await recordAndDispatch();
};

export const emitAppEvent = <K extends keyof AppEventPayloads>(
  name: K,
  data: AppEventPayloads[K] & Record<string, unknown>,
): Promise<void> => emitAppEvents([{ name, data } as AppEventEmission]);
