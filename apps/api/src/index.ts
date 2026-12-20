import '#/config/env';
import { redisClient } from '@template/db';
import { LogScope, log } from '@template/shared/logger';
import { app } from '#/app';
import { initializeOpenTelemetry, shutdownOpenTelemetry } from '#/config/otel';
import { registerHooks } from '#/hooks';
import { flushOutbox } from '#/jobs/outbox';
import { initGracefulShutdown, onShutdown } from '#/lib/shutdown';
import {
  acceptWebSocket,
  drainConnections,
  initWebSocketPubSub,
  pauseAndReauthorizeSubscriptions,
  registerSocketAccessChangeHandler,
  startReauthorizeOpenSubscriptionsInterval,
  startStaleConnectionCleanupInterval,
  websocketHandler,
} from '#/ws';

await initializeOpenTelemetry();

// Register database hooks (cache clear, webhooks)
registerHooks();

// Initialize graceful shutdown (must be first)
initGracefulShutdown({ timeout: 30_000 });

// Initialize WebSocket pub/sub for cross-server broadcasting
registerSocketAccessChangeHandler(pauseAndReauthorizeSubscriptions);
initWebSocketPubSub();

startStaleConnectionCleanupInterval();
startReauthorizeOpenSubscriptionsInterval();

const server = Bun.serve({
  port: process.env.PORT,
  fetch(req, server) {
    // Handle WebSocket upgrade requests
    if (req.headers.get('upgrade') === 'websocket') {
      return acceptWebSocket(req, server);
    }
    return app.fetch(req);
  },
  websocket: websocketHandler,
});

let stoppedServer: Promise<void>;

// Register shutdown handlers (order matters)
onShutdown(async () => {
  // 1. Stop accepting new connections
  stoppedServer = server.stop();
  log.info('Stopped accepting new connections', LogScope.api);
});

onShutdown(async () => {
  // 2. Drain WebSocket connections
  await drainConnections();
  await stoppedServer;
});

onShutdown(async () => {
  // 2.5 Persist any buffered overflow spills before Redis/DB close (API handlers can spill too)
  await flushOutbox();
});

onShutdown(async () => {
  // 3. Close Redis connections
  try {
    const redis = redisClient();
    await redis.quit();
    log.success('Redis connections closed', LogScope.api);
  } catch {
    // Redis might not be initialized
  }
});

log.box(`API running at http://localhost:${server.port}`, LogScope.api);
log.info(`OpenAPI docs: http://localhost:${server.port}/openapi/docs`, LogScope.api);
log.info(`Health check: http://localhost:${server.port}/health`, LogScope.api);
log.info(`WebSocket: ws://localhost:${server.port}`, LogScope.api);

onShutdown(shutdownOpenTelemetry);
