// @wip — barrel for the in-flight ws/ rewrite (see pubsub.ts / handler.ts).

export {
  acceptWebSocket,
  startStaleConnectionCleanupInterval,
  websocketHandler,
} from '#/ws/handler';
export { connectionStats, drainConnections } from '#/ws/lifecycle';
export { pauseAndReauthorizeSubscriptions } from '#/ws/pauseAndReauthorizeSubscriptions';
export { canSubscribe } from '#/ws/probe';
export {
  broadcast,
  initWebSocketPubSub,
  isPubSubEnabled,
  registerSocketAccessChangeHandler,
  sendToChannel,
} from '#/ws/pubsub';
export { startReauthorizeOpenSubscriptionsInterval } from '#/ws/reauthorizeOpenSubscriptions';
export type { WSData, WSMessage, WSSocket } from '#/ws/types';
