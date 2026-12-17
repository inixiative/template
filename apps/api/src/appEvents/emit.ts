/**
 * @atlas
 * @kind entrypoint
 * @partOf primitive:appEvents
 * @uses none
 */
import { emitAppEvents } from '#/appEvents/emitAppEvents';
import type { AppEventEmission, AppEventPayloads } from '#/appEvents/handlers';

export const emitAppEvent = <K extends keyof AppEventPayloads>(
  name: K,
  data: AppEventPayloads[K] & Record<string, unknown>,
): Promise<void> => emitAppEvents([{ name, data } as AppEventEmission]);
