import { makeSerializedQueue } from '@template/shared/utils';
import type { WSData, WSSocket } from '#/ws/types';

// A real recorder object shaped like a ServerWebSocket — NOT a spyOn mock. Bun
// sockets can't be instantiated without a live server, so registry/delivery
// tests store this and read `sent` / `closeInfo`. Real-socket behavior is
// covered by handler/upgrade integration tests, not here.

const WS_OPEN = 1;
const WS_CLOSED = 3;

let seq = 0;

export type SentFrame = Record<string, unknown>;

export const sentFrames = <Frame extends SentFrame = SentFrame>(sent: readonly string[]): Frame[] =>
  sent.map((message) => JSON.parse(message) as Frame);

export type TestSocketHandle = {
  socket: WSSocket;
  sent: string[];
  markClosed: () => void;
  dropSends: () => void;
  closeInfo: () => { code: number; reason: string } | null;
};

export const createTestSocket = (data?: Partial<WSData>): TestSocketHandle => {
  const now = Date.now();
  const sent: string[] = [];
  let readyState = WS_OPEN;
  let dropping = false;
  let closeInfo: { code: number; reason: string } | null = null;

  const socket = {
    data: {
      connectionId: data?.connectionId ?? `conn-${++seq}`,
      userId: data?.userId ?? null,
      headers: data?.headers ?? {},
      channels: data?.channels ?? new Set<string>(),
      streams: data?.streams ?? new Set<string>(),
      projectedStreams: new Map(),
      heldAppends: data?.heldAppends ?? new Map<string, string[]>(),
      accessChangeCount: data?.accessChangeCount ?? 0,
      latestStreamFrames: data?.latestStreamFrames ?? new Map(),
      connectedAt: data?.connectedAt ?? now,
      lastPing: data?.lastPing ?? now,
      queue: data?.queue ?? makeSerializedQueue(),
    } satisfies WSData,
    get readyState() {
      return readyState;
    },
    send(message: string) {
      if (dropping || readyState !== WS_OPEN) return 0;
      sent.push(message);
      return message.length;
    },
    close(code: number, reason: string) {
      readyState = WS_CLOSED;
      closeInfo = { code, reason };
    },
  } as unknown as WSSocket;

  return {
    socket,
    sent,
    markClosed: () => {
      readyState = WS_CLOSED;
    },
    dropSends: () => {
      dropping = true;
    },
    closeInfo: () => closeInfo,
  };
};
