/**
 * @atlas
 * @kind test
 * @partOf infrastructure:observability
 * @uses none
 */
import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { log, withLogContext } from '@template/shared/logger';
import { observeLogRecords } from '@template/shared/logger/records';
import {
  captureTraceContext,
  incrementCounter,
  recordDuration,
  SpanKind,
  withRemoteTrace,
  withSpan,
} from '@template/shared/telemetry';
import {
  parseOtlpHeaders,
  signalExportOptions,
  telemetryConfigFromEnv,
} from '@template/shared/telemetry/config';
import { initializeTelemetry } from '@template/shared/telemetry/initialize';
import { installEnvOverrideProxy, withEnv } from '@template/shared/utils/envOverrides';

installEnvOverrideProxy();

type Batch = {
  path: string;
  authorization: string | null;
  contentType: string | null;
  body: Buffer;
};
const batches: Batch[] = [];
let refusedSignals: string[] = [];
const receiver = Bun.serve({
  port: 0,
  async fetch(request) {
    batches.push({
      path: new URL(request.url).pathname,
      authorization: request.headers.get('authorization'),
      contentType: request.headers.get('content-type'),
      body: Buffer.from(await request.arrayBuffer()),
    });
    return Response.json(
      {},
      { status: refusedSignals.some((signal) => request.url.endsWith(signal)) ? 402 : 200 },
    );
  },
});
const textOf = (exported: Batch[]) =>
  exported.map((batch) => batch.body.toString('latin1')).join('');
const hexOf = (exported: Batch[]) => exported.map((batch) => batch.body.toString('hex')).join('');

const wireTypes = { varint: 0, fixed64: 1, bytes: 2, fixed32: 5 } as const;
type WireType = keyof typeof wireTypes;
type ProtobufField = { number: number; wireType: number; value: bigint | Buffer };
const protobufFields = (message: Buffer): ProtobufField[] => {
  const fields: ProtobufField[] = [];
  let offset = 0;
  const varint = () => {
    let value = 0n;
    for (let shift = 0n; ; shift += 7n) {
      if (offset >= message.length) throw new Error('Truncated protobuf varint');
      const byte = message[offset++]!;
      value |= BigInt(byte & 0x7f) << shift;
      if (byte < 0x80) return value;
    }
  };
  const take = (length: number) => {
    if (offset + length > message.length) throw new Error('Truncated protobuf field');
    offset += length;
    return message.subarray(offset - length, offset);
  };
  const fixedLength: Record<number, number> = { 1: 8, 5: 4 };
  while (offset < message.length) {
    const tag = Number(varint());
    const wireType = tag & 7;
    fields.push({
      number: tag >> 3,
      wireType,
      value: wireType === 0 ? varint() : take(fixedLength[wireType] ?? Number(varint())),
    });
  }
  return fields;
};
const fieldOf = (message: Buffer, number: number, wireType: WireType) =>
  protobufFields(message).find(
    (field) => field.number === number && field.wireType === wireTypes[wireType],
  )?.value;
const messagesAt = (message: Buffer, ...path: number[]): Buffer[] =>
  path.reduce(
    (messages, number) =>
      messages.flatMap((each) =>
        protobufFields(each).flatMap((field) =>
          field.number === number && field.wireType === wireTypes.bytes
            ? [field.value as Buffer]
            : [],
        ),
      ),
    [message],
  );
const exportedMetric = (name: string) =>
  batches
    .filter((batch) => batch.path.endsWith('/metrics'))
    .flatMap((batch) => messagesAt(batch.body, 1, 2, 2))
    .find((metric) => String(fieldOf(metric, 1, 'bytes')) === name);
let sdk: ReturnType<typeof initializeTelemetry>;
const oldLevel = log.level;
beforeAll(async () => {
  log.level = 'info';
  sdk = await withEnv(
    {
      OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: `${receiver.url}betterstack/v1/logs`,
      OTEL_EXPORTER_OTLP_LOGS_HEADERS: 'Authorization=Bearer%20logs-test-key',
    },
    () =>
      initializeTelemetry({
        endpoint: `${receiver.url}newrelic`,
        headers: { authorization: 'traces-test-key', 'Content-Type': 'application/json' },
        sampleRatio: 1,
        serviceName: 'telemetry-test-api',
        serviceVersion: 'test',
        environment: 'test',
        role: 'api',
      }),
  );
});
afterAll(async () => {
  log.level = oldLevel;
  await sdk.shutdown();
  await receiver.stop();
});

describe('OTLP pipeline', () => {
  it('exports useful latency distributions for millisecond and second durations', async () => {
    const name = 'test.latency.distribution';
    for (const seconds of [0.001, 0.1, 4]) recordDuration(name, seconds, {});
    await sdk.forceFlush();
    const metric = exportedMetric(name)!;
    expect(String(fieldOf(metric, 3, 'bytes'))).toBe('s');
    const [point] = messagesAt(metric, 9, 1);
    expect((fieldOf(point!, 4, 'fixed64') as Buffer).readBigUInt64LE()).toBe(3n);
    const bucketCounts = fieldOf(point!, 6, 'bytes') as Buffer;
    expect(
      Array.from({ length: bucketCounts.length / 8 }, (_unused, index) =>
        bucketCounts.readBigUInt64LE(index * 8),
      ).filter((count) => count > 0n),
    ).toEqual([1n, 1n, 1n]);
  });

  it('exports counters as monotonic sums of every increment', async () => {
    const name = 'test.counter.bytes';
    for (const value of [1, 2, 3]) incrementCounter(name, value, { domain: 'user' }, 'By');
    await sdk.forceFlush();
    const metric = exportedMetric(name)!;
    expect(String(fieldOf(metric, 3, 'bytes'))).toBe('By');
    const [sum] = messagesAt(metric, 7);
    expect(fieldOf(sum!, 3, 'varint')).toBe(1n);
    const [point] = messagesAt(sum!, 1);
    expect((fieldOf(point!, 4, 'fixed64') as Buffer).readDoubleLE()).toBe(6);
  });

  it('exports correlated structured logs, traces and metrics to separate destinations', async () => {
    let parentTrace = '';
    await withLogContext({ requestId: 'request-1' }, () =>
      withSpan('request', { kind: SpanKind.SERVER }, async (span) => {
        parentTrace = span.spanContext().traceId;
        log
          .child({ component: 'reminders', botId: 'bot-1' })
          .info({ event: 'reminder.sent', nested: { password: 'private-value' } }, 'Reminder sent');
        const serializedCarrier = JSON.parse(JSON.stringify(captureTraceContext()));
        await withRemoteTrace(serializedCarrier, () =>
          withSpan('worker', { kind: SpanKind.CONSUMER }, async (worker) => {
            expect(worker.spanContext().traceId).toBe(parentTrace);
          }),
        );
        recordDuration('test.operation.duration', 0.2, { outcome: 'success' });
      }),
    );
    await sdk.forceFlush();
    const logs = batches.filter((batch) => batch.path.includes('logs'));
    expect(logs.length).toBeGreaterThan(0);
    expect(
      logs.every(
        (batch) =>
          batch.path === '/betterstack/v1/logs' && batch.authorization === 'Bearer logs-test-key',
      ),
    ).toBe(true);
    const logsText = textOf(logs);
    expect(logsText).toContain('reminder.sent');
    expect(logsText).toContain('request-1');
    expect(logsText).toContain('bot-1');
    expect(hexOf(logs)).toContain(parentTrace);
    expect(logsText).not.toContain('private-value');
    const traces = batches.filter((batch) => batch.path.endsWith('/traces'));
    expect(traces.every((batch) => batch.authorization === 'traces-test-key')).toBe(true);
    expect(hexOf(traces)).toContain(parentTrace);
    expect(textOf(batches.filter((batch) => batch.path.endsWith('/metrics')))).toContain(
      'test.operation.duration',
    );
    expect(batches.every((batch) => batch.contentType === 'application/x-protobuf')).toBe(true);
  });

  it('a flush names every signal the destination refused, and only those', async () => {
    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    refusedSignals = ['logs', 'metrics'];
    try {
      await withSpan('refused-flush', {}, async () => log.info('Refused by the destination'));
      await expect(sdk.forceFlush()).rejects.toThrow('Telemetry export failed for logs, metrics');
    } finally {
      refusedSignals = [];
      warn.mockRestore();
    }
    await sdk.forceFlush();
  });

  it('preserves tags and filters sensitive values before every observer', () => {
    const records: unknown[] = [];
    const stop = observeLogRecords((record) => records.push(record));
    const circular: Record<string, unknown> = { nested: { apiKey: 'do-not-export' } };
    circular.self = circular;
    log.error(
      {
        circular,
        count: 1n,
        err: new Error(
          'Failed https://example.test/auth?access_token=do-not-export&email=a@b.test',
        ),
      },
      'safe message',
    );
    stop();
    const output = JSON.stringify(records);
    expect(output).not.toContain('do-not-export');
    expect(output).not.toContain('a@b.test');
    expect(output).toContain('[Circular]');
    expect(output).toContain('safe message');
  });

  it('sanitizes positional Prisma errors before composing the log message', () => {
    const records: unknown[] = [];
    const stop = observeLogRecords((record) => records.push(record));
    const error = new Error('Invalid invocation: data: { body: confidential-patient-note }');
    error.name = 'PrismaClientKnownRequestError';
    log.error('Query failed', error);
    stop();
    expect(JSON.stringify(records)).not.toContain('confidential-patient-note');
    expect(JSON.stringify(records)).toContain('Database operation failed');
  });

  it('retains correlation on wide records and never leaks sensitive child bindings into scopes', async () => {
    const records: { fields: Record<string, unknown> }[] = [];
    const stop = observeLogRecords((record) => records.push(record));
    try {
      await withSpan('wide-record', {}, async (span) => {
        log
          .child({ token: 'private-scope-token' })
          .info(
            Object.fromEntries(Array.from({ length: 110 }, (_, index) => [`field${index}`, index])),
            'Wide record',
          );
        expect(records[0]?.fields.trace_id).toBe(span.spanContext().traceId);
        expect(Array.isArray(records[0]?.fields.scopes)).toBe(true);
      });
      expect(JSON.stringify(records)).not.toContain('private-scope-token');
    } finally {
      stop();
    }
  });

  it('isolates observer failures from application code', () => {
    const stop = observeLogRecords(() => {
      throw new Error('sink failed');
    });
    expect(() => log.info('Application continues')).not.toThrow();
    stop();
  });
});

describe('telemetry configuration', () => {
  for (const environment of ['pr', 'staging', 'prod']) {
    it(`exports configured ${environment} telemetry by default and honors opt-out`, async () => {
      await withEnv(
        {
          ENVIRONMENT: environment,
          OTEL_ENABLED: undefined,
          OTEL_EXPORTER_OTLP_ENDPOINT: 'https://example.test',
        },
        async () => {
          expect(telemetryConfigFromEnv('api')?.environment).toBe(environment);
          expect(telemetryConfigFromEnv('worker')?.role).toBe('worker');
          await withEnv({ OTEL_ENABLED: 'false' }, () =>
            expect(telemetryConfigFromEnv('api')).toBeNull(),
          );
        },
      );
    });
  }
  for (const environment of ['local', 'test', undefined]) {
    it(`requires opt-in for ${environment ?? 'unspecified'} telemetry`, async () => {
      await withEnv(
        {
          ENVIRONMENT: environment,
          OTEL_ENABLED: undefined,
          OTEL_EXPORTER_OTLP_ENDPOINT: 'https://example.test',
        },
        async () => {
          expect(telemetryConfigFromEnv('api')).toBeNull();
          await withEnv({ OTEL_ENABLED: 'true' }, () =>
            expect(telemetryConfigFromEnv('api')).not.toBeNull(),
          );
        },
      );
    });
  }
  it('does not export without a configured destination', async () => {
    await withEnv(
      { ENVIRONMENT: 'prod', OTEL_ENABLED: undefined, OTEL_EXPORTER_OTLP_ENDPOINT: undefined },
      () => expect(telemetryConfigFromEnv('api')).toBeNull(),
    );
  });

  it('respects literal false and validates enabled configuration', async () => {
    expect(
      await withEnv(
        { OTEL_ENABLED: 'false', OTEL_EXPORTER_OTLP_ENDPOINT: 'https://example.test' },
        () => telemetryConfigFromEnv('api'),
      ),
    ).toBeNull();
    expect(
      withEnv({ OTEL_ENABLED: 'true', OTEL_EXPORTER_OTLP_ENDPOINT: '' }, () =>
        telemetryConfigFromEnv('api'),
      ),
    ).rejects.toThrow();
  });
  it('parses encoded credentials without losing equals signs', () => {
    expect(parseOtlpHeaders('Authorization=Bearer%20abc%3D%3D')).toEqual({
      Authorization: 'Bearer abc==',
    });
  });
  it('will not forward default credentials to a different provider', async () => {
    await expect(
      withEnv(
        {
          OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: 'https://other.test/v1/logs',
          OTEL_EXPORTER_OTLP_LOGS_HEADERS: undefined,
        },
        () => signalExportOptions('logs', 'https://one.test', { 'api-key': 'private' }),
      ),
    ).rejects.toThrow('explicit signal headers');
  });
});
