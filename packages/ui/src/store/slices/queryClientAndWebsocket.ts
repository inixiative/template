/**
 * @atlas
 * @kind client, store
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { channelKey, WS_CHANNELS } from '@template/shared/ws';
import { apiBaseUrl } from '@template/ui/lib/apiBaseUrl';
import { createApiWebsocket } from '@template/ui/lib/ws/createApiWebsocket';
import { dataStreamOfQueryKey } from '@template/ui/lib/ws/dataStreamQueryKey';
import type { AppStore } from '@template/ui/store/types';
import type { QueryClientAndWebsocketSlice } from '@template/ui/store/types/queryClientAndWebsocket';
import type { StateCreator } from 'zustand';

export const createQueryClientAndWebsocketSlice: StateCreator<
  AppStore,
  [],
  [],
  QueryClientAndWebsocketSlice
> = (set, get) => {
  // API websocket — derive ws(s):// from the http(s) API url. Connect happens on app load via
  // useApiWebsocket; identity sends are driven by the auth slice.
  const wsUrl = apiBaseUrl().replace(/^http/, 'ws');

  // The channel a query subscribes to, or null if it isn't a registered live query.
  const liveChannel = (queryKey: readonly unknown[]): string | null => {
    const key = queryKey[0] as { _id?: string; path?: Record<string, unknown> };
    const id = key?._id;
    if (!id || !Object.hasOwn(WS_CHANNELS, id)) return null;
    return channelKey({ _id: id, path: key.path });
  };

  return {
    queryClient: null,
    // On reconnect, refetch live queries to recover any invalidations missed while disconnected.
    websocket: createApiWebsocket(wsUrl, {
      currentQueryClient: () => get().queryClient,
      onReconnect: () => {
        get().queryClient?.invalidateQueries({
          predicate: (query) => liveChannel(query.queryKey) !== null,
        });
      },
    }),

    connectQueryClientToWebsocket: (queryClient) => {
      set({ queryClient });
      // Pipe live queries to channel subscriptions and stream queries to open streams; the websocket owns replay.
      queryClient.getQueryCache().subscribe((event) => {
        const stream = dataStreamOfQueryKey(event.query.queryKey);
        if (stream) {
          if (event.type === 'observerAdded') get().websocket.open(stream);
          else if (event.type === 'observerRemoved') get().websocket.close(stream);
          return;
        }
        const channel = liveChannel(event.query.queryKey);
        if (!channel) return;
        if (event.type === 'observerAdded') get().websocket.subscribe(channel);
        else if (event.type === 'observerRemoved') get().websocket.unsubscribe(channel);
      });
    },
  };
};
