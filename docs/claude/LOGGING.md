# Logging and monitoring

<!-- toc:start -->

## Contents

- [Structured logging](#structured-logging)
- [Setup](#setup)
  - [Providers](#providers)
  - [What reaches the API](#what-reaches-the-api)
  - [Browser setup](#browser-setup)
- [Check that a destination accepts the data](#check-that-a-destination-accepts-the-data)
- [Coverage and limits](#coverage-and-limits)
- [Following an incident](#following-an-incident)

<!-- toc:end -->

The application emits three kinds of evidence:

| Signal | Answers | Example |
| --- | --- | --- |
| Structured logs | What happened, with which identifiers? | Webhook delivery failed; job ID and attempt |
| Traces | Where did this operation spend time or fail? | Browser → API → Prisma/Redis → worker |
| Metrics | How often, how slow, how much? | Error rate, request latency, queue depth, memory |

Pino and Consola are logger libraries, not hosting services. The existing shared logger is the adapter boundary: Pino writes JSON in hosted environments; Consola displays readable output in local/test. OpenTelemetry carries logs, traces and metrics to an OTLP-compatible destination. The SDK uses fetch-based OTLP/HTTP exporters that send protobuf, the one encoding every provider below accepts for all three signals; it does not rely on Node monkey-patching under Bun.

## Structured logging

```typescript
import { log, withLogContext } from '@template/shared/logger';

await withLogContext({ webhookSubscriptionId, operation: 'sendWebhook' }, async () => {
  log.info({ event: 'webhook.sent', webhookEventId }, 'Webhook sent');
});
```

Both `log.info(fields, message)` and `log.info(message, fields)` preserve object fields. Child bindings survive: `log.child({ component: 'webhooks', webhookSubscriptionId })`. Nested objects stay objects in Pino output; OTLP log attributes serialize nested objects as JSON for compatibility with providers that require primitive attribute values. Put frequently searched identifiers in top-level fields.

`withLogScope(id, fn)` adds a display scope. Passing `LogScope.worker` as the last argument appends a scope. `withLogContext(fields, fn)` adds named searchable fields across async calls. API logs acquire `requestId`; worker logs acquire `jobId`, `jobName`, and `attempt`. Active spans add `trace_id` and `span_id`, including on error logs.

`LOG_LEVEL` filters all facade outputs, including OTLP and job-log broadcasts. `success` and `box` map to info severity. Scoped broadcasts still receive text; failures in an observer or broadcaster do not interrupt application code. The native `pinoLogger` export supports SDKs that require Pino itself, but only calls through the `log` facade join the OTLP/broadcast pipeline.

Masking runs before sinks: sensitive field names (passwords, credentials, tokens, cookies, email, phone, body, payload), credential-bearing URL userinfo, URL queries/fragments in messages, and common authorization strings. Error stacks are bounded; Prisma error details omit SQL/input dumps. Circular structures and bigint are supported. Oversized records lose fields rather than generating enormous export batches. This is a safeguard, not permission to log arbitrary user text. Use identifiers and event names; never log message bodies, headers, raw SQL, query arguments or whole user records.

## Setup

Run `bun run init`, choose **Monitoring**, then choose a provider or disable. The task asks only for what that provider needs and stores the resulting settings in Infisical's `/api` path. Browser paths receive only an enable flag and sampling ratio. Each secret write records its progress; rerunning safely reapplies settings after partial failure. Settings flow through the existing environment imports. Apply them with the normal deployment flow; browser changes need a rebuild. This task does not create provider accounts, datasets, purchase plans, or deploy services.

Headless setup is `MONITORING_PROVIDER=<provider> bun run init:agent --section=monitoring` with that provider's variables below (`MONITORING_PROVIDER=off` disables). `OTEL_BROWSER_ENABLED=true` and `OTEL_TRACES_SAMPLER_ARG` are optional for every provider. The monitoring section is optional and is not run by the unattended full flow unless explicitly selected.

### Providers

The presets live in `init/tasks/monitoringPresets.ts`. A provider is an endpoint and the headers each signal needs; nothing provider-specific runs in the API.

| `MONITORING_PROVIDER` | Variables | Create first |
| --- | --- | --- |
| `axiom` | `AXIOM_DOMAIN` (your edge deployment's domain, or `api.axiom.co`), `AXIOM_API_TOKEN`, `AXIOM_LOGS_DATASET`, `AXIOM_TRACES_DATASET`, `AXIOM_METRICS_DATASET` | Three datasets: two of kind Events (logs, traces) and one of kind Metrics. Axiom requires a dedicated dataset per signal. An API token that can ingest into all three |
| `betterStack` | `BETTER_STACK_INGESTING_HOST`, `BETTER_STACK_SOURCE_TOKEN` | One OpenTelemetry source. Use its source token, not a management API token |
| `grafanaCloud` | `GRAFANA_CLOUD_OTLP_ENDPOINT` (from the stack's OpenTelemetry tile, ends in `/otlp`), `GRAFANA_CLOUD_INSTANCE_ID`, `GRAFANA_CLOUD_ACCESS_TOKEN` | An access policy token that can write metrics, logs and traces |
| `otlp` | `OTEL_EXPORTER_OTLP_ENDPOINT` (base URL), `OTEL_EXPORTER_OTLP_HEADERS` (`key=value` pairs, may be blank) | Any other OTLP/HTTP destination, including a Collector |

Axiom reads the logs and traces dataset from `X-Axiom-Dataset` and the metrics dataset from `X-Axiom-Metrics-Dataset`; the preset sets each. It accepts gauges, sums, histograms and summaries, and not exponential histograms (the built-in metrics use none).

The Grafana Cloud preset follows Grafana's documentation and has not been run against a live stack. Metrics leave this SDK with delta temporality (`packages/shared/src/telemetry/initialize.ts`); Grafana's metrics store is cumulative, so run the check below before relying on its metrics.

References: [Axiom OpenTelemetry](https://axiom.co/docs/send-data/opentelemetry), [Better Stack OpenTelemetry](https://betterstack.com/docs/logs/open-telemetry/), [Grafana Cloud OTLP](https://grafana.com/docs/grafana-cloud/send-data/otlp/send-data-otlp/).

### What reaches the API

Setup writes one base endpoint and, for each signal, a complete endpoint and its headers:

```dotenv
OTEL_ENABLED=true
OTEL_SERVICE_NAME=template
OTEL_EXPORTER_OTLP_ENDPOINT=https://api.axiom.co
OTEL_EXPORTER_OTLP_LOGS_ENDPOINT=https://api.axiom.co/v1/logs
OTEL_EXPORTER_OTLP_LOGS_HEADERS=Authorization=Bearer%20YOUR_TOKEN,X-Axiom-Dataset=YOUR_LOGS_DATASET
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=https://api.axiom.co/v1/traces
OTEL_EXPORTER_OTLP_TRACES_HEADERS=Authorization=Bearer%20YOUR_TOKEN,X-Axiom-Dataset=YOUR_TRACES_DATASET
OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=https://api.axiom.co/v1/metrics
OTEL_EXPORTER_OTLP_METRICS_HEADERS=Authorization=Bearer%20YOUR_TOKEN,X-Axiom-Metrics-Dataset=YOUR_METRICS_DATASET
OTEL_TRACES_SAMPLER_ARG=1
OTEL_BROWSER_ENABLED=true
```

To send one signal to a different provider, set that signal's two variables by hand. A signal-specific endpoint is a **complete URL**, including `/v1/logs`, `/v1/traces`, or `/v1/metrics`. The general endpoint is a base URL. A different-origin endpoint requires explicit signal headers, even if empty, to prevent forwarding another provider's credentials. Signal headers replace general headers. Percent-encode header values containing commas or other separators.

API and worker names are `${OTEL_SERVICE_NAME}-api` and `-worker`; browser names are `-web`, `-admin`, and `-superadmin`. The service name setting is a **base name** (change older values such as `template-api` to `template`). Resources also carry environment, service version and process instance ID. `OTEL_SERVICE_VERSION` overrides the Railway commit SHA fallback.

Monitoring settings stored in Infisical `root` are inherited by `pr`, `staging`, and `prod`; each environment can override or disable them independently. API and worker export automatically in these hosted environments when an OTLP endpoint is configured and `OTEL_ENABLED` is unset. Missing destinations leave export inactive. Local, test, and unspecified environments require `OTEL_ENABLED=true`. This decision uses `ENVIRONMENT`, not `NODE_ENV`.

`OTEL_ENABLED=false` disables exports; ordinary console logging continues. Enabled but invalid settings fail startup visibly. Local and test exports are allowed only when explicitly enabled.

### Browser setup

Set these build-time variables for each frontend:

```dotenv
VITE_OTEL_ENABLED=true
VITE_OTEL_SAMPLE_RATIO=1
```

`VITE_API_URL` identifies the API. Configure `WEB_URL`, `ADMIN_URL`, and `SUPERADMIN_URL` on the API; their exact HTTP(S) origins are allowed, including when configured URLs have paths or trailing slashes. Browser capture remains explicitly controlled by `VITE_OTEL_ENABLED` and server ingestion by `OTEL_BROWSER_ENABLED`, in every environment. The browser SDK batches page-load spans, API SDK request spans, unhandled errors/rejections and React errors. It attaches `traceparent` only to this API's requests; query strings and request bodies are never recorded. Collection starts asynchronously after enabling the browser SDK; very early startup failures/requests may precede it. After three failed exports in a row (the endpoint answering non-2xx or unreachable), the browser SDK stops collecting until the page reloads; a successful export resets the count.

A bounded, origin-checked, rate-limited `/api/telemetry/browser` endpoint validates browser events and converts them to OTLP traces. This one forwarder sends OTLP JSON, which every provider above accepts for traces. It stamps browser service identity itself and forwards only to configured server destinations. It accepts no arbitrary URL, header, or resource attributes. Browser evidence is explicitly marked `telemetry.source=browser`: it is client-reported evidence, not a trusted audit trail. Origins reduce accidental/drive-by use, not forged server callers; apply edge rate limits if exposed publicly. Sampling, per-IP and global ingress limits cap routine volume. The existing Redis limiter fails open on Redis outages.

No provider credentials belong in `VITE_*`. Browser console logs remain local via `@template/ui/lib/frontendLogger`; automatic browser errors are sent as trace exception events. This is basic browser telemetry, not session replay, source-map management or a full RUM suite.

## Check that a destination accepts the data

```sh
bun run with prod api bun scripts/monitoring/smoke.ts
```

The smoke command sends one correlated log, trace and metric with the settings it is given, always sampling its own trace, and prints a trace ID to search for in the provider. It exits non-zero and names every signal whose request failed or got a non-2xx answer (`Telemetry export failed for logs, metrics`); the `telemetry.export.failed` line for each carries the HTTP status. A destination that answers 200 and drops some records is not caught, so search for the trace ID to confirm. Run it after every change of provider, plan or credentials: a running app or a healthy HTTP endpoint does not establish that telemetry is being ingested. The password sample must appear as `[MASKED]`.

To inspect the data with no provider at all:

```sh
docker compose -f scripts/monitoring/compose.yaml up -d
OTEL_ENABLED=true OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 bun scripts/monitoring/smoke.ts
docker compose -f scripts/monitoring/compose.yaml logs collector
docker compose -f scripts/monitoring/compose.yaml down
```

The pinned Collector validates real OTLP requests and prints all three signal types. Clear any hosted signal overrides when testing locally. For a running local API/worker use the same settings in `apps/api/.env.local`; enable browser capture separately if desired. Nothing leaves your computer in this configuration.

## Coverage and limits

| Area | Included | Separate work |
| --- | --- | --- |
| API | Route-template spans; duration/status metrics; request correlation; health excluded | External-provider instrumentation at integration boundaries |
| Jobs | Persisted trace carrier through BullMQ/outbox; attempt span, duration, correlated failure log; queue counts | Age/SLA policies, alert rules |
| Prisma | Logical operation/model spans and duration/outcome; no SQL or args | Database host CPU, locks, slow-query analysis, connection-pool monitoring |
| Redis | Command duration/outcome; no keys/values; callback/pipeline semantics retained | Redis server memory, evictions, replication; blocking/pubsub commands excluded |
| Runtime | Process RSS, heap usage and CPU time | Host/container/disk/network metrics via infrastructure agents or Collector receivers |
| Browser | Navigation load, SDK requests, unhandled/React errors; cross-service trace IDs | Web Vitals, source maps, session replay, pre-initialization failures |
| Business | `withSpan`, `recordDuration`, structured event fields available to integrations | Delivery receipts, LLM latency/token/cost, storage/email/webhook outcomes |

Trace sampling uses a parent-based ratio; metrics and logs remain independent. Changing the ratio can leave logs with trace IDs whose spans were not retained. Labels on built-in metrics are bounded route/model/operation/state names; user/job IDs belong in logs and spans, never metric labels.

Export is bounded and best-effort: batches use finite queues/timeouts and drop on collector rejection/outage rather than blocking business operations. Failures produce a rate-limited console warning without credentials or collector response bodies. Graceful API/worker shutdown drains work then flushes providers. Abrupt process termination can lose buffered data. Use a nearby Collector with a persistent sending queue if loss-resistant delivery is required. Do not also scrape stdout into the same log backend without filtering, or every log will be ingested twice.

The warning is a JSON record with `event=telemetry.export.failed`, the affected `signal` (`logs`, `traces`, or `metrics`), and `httpStatus` when a collector responded (e.g. `402` points at the provider account, `401`/`403` at credentials, `429` at rate limits). A failure before any response (timeout, transport, serialization, stopped exporter) has no `httpStatus`. Warnings bypass the application log pipeline to avoid recursive export and are limited to one per minute per signal exporter. No destination URL, credentials, payload, response body, or raw error is logged. A running app or healthy HTTP endpoint does not establish successful telemetry ingestion.

## Following an incident

1. Open the failed or slow operation's trace and copy its trace ID.
2. Search the logs for `trace_id` with that value.
3. Follow `requestId`, `jobId`, and the structured `event` field to understand the domain event.

Retention is separate for each signal, and on Axiom each signal is its own dataset: a trace may outlive its logs. Provider deep links and saved dashboards can be added after account/source IDs are known. Superadmin alerting on these signals is proposed in `tickets/OTEL-002-superadmin-alerts.md`.

The existing Sentry error-reporter adapter remains available independently; enabling OTel does not configure or remove it.
