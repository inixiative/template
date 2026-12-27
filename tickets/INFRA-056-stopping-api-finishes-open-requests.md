# INFRA-056 — A stopping API lets open requests finish and always saves its buffered jobs

**Status:** 🆕 Not Started (fixed in Kingdom, 2026-12-25) · **Line:** INFRA · **Priority:** Medium · **Related:** INFRA-021 (jobs overflow buffer)

## What goes wrong

On SIGTERM the API closes every WebSocket at once, then waits for `server.stop()` without a limit, then
saves its buffered jobs (`flushOutbox()`), and is forced out at 30 seconds.

- **One request open longer than 30 seconds loses the buffered jobs.** `server.stop()` waits for it, the
  forced exit comes first, and `flushOutbox()` never runs.
- **A request that waits for an answer over a WebSocket never gets it.** Its socket closes before the
  request ends. The template has no such request yet; an app that lets a client answer over its socket does.

## The fix

`stopServing(server, openRequestsTimeoutMs)` in `apps/api/src/lib/`, called by the first shutdown step
with the shutdown timeout less five seconds:

1. `void server.stop()`: no new connections. It is never awaited, since it waits for open sockets too.
2. Wait while `server.pendingRequests > 0`, at most the given time (25 seconds), and log a warning with
   the number still open.
3. `await Promise.all([drainConnections(), flushOutbox()])`. The drain clears the registry before its first
   `await`, so no socket brings new work. The save runs beside it because it needs only the database: with
   Redis down, a drain step that waits for Redis can last until the forced exit.

`flushOutbox()` no longer has its own shutdown step. Redis closes after `stopServing` returns.

**An app whose clients hold presence in Redis** clears that presence inside the drain, awaited, before the
socket closes. Afterwards is too late twice over: Redis may have quit, and a client that reconnected to the
new server in the meantime would be marked offline. The socket's own close handler must not repeat it.

**The host must allow the time.** Railway kills a replaced service as soon as the new one is up unless the
service variable `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` is set. Use 35, five more than the forced exit, on
the API and the worker, and only once this fix runs there: before it, the longer wait only delays the kill.
Setting it with `railway environment edit` did nothing and reported no error; the service variable works.
Init sets the other Railway service values (`init/api/`, `init/tasks/railwaySetup.ts`), so this belongs there.

## Tests

- A request that is answered over a socket during a stop gets its answer, and the socket closes only then.
- A request that outlasts the limit holds up neither the stop nor the sockets.
- The buffered jobs are saved while a drain step is still waiting.
- With presence: it is gone when the socket closes, and a client that has reconnected stays online.

## One more thing it does not fix

Two merges in a row make two overlapping deploys, and the second can stop the first's new API seconds after
it started. A request that landed there gets the same 25 seconds and no more. Merge the next one only when
the last is live.
