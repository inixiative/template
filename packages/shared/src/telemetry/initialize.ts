/**
 * @atlas
 * @kind service
 * @partOf infrastructure:observability
 * @uses none
 */
import { context, logs, metrics, propagation, SeverityNumber, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import {
  ProtobufLogsSerializer,
  ProtobufMetricsSerializer,
  ProtobufTraceSerializer,
} from '@opentelemetry/otlp-transformer';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';
import {
  AggregationTemporality,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics';
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import { stringifyLogValue } from '@template/shared/logger/maskLogValue';
import { observeLogRecords } from '@template/shared/logger/records';
import { signalExportOptions, type TelemetryConfig } from '@template/shared/telemetry/config';
import { createFetchExporter } from '@template/shared/telemetry/fetchExporter';
import { mapValues } from 'es-toolkit';

let instance: ReturnType<typeof startTelemetry> | undefined;
const startTelemetry = (config: TelemetryConfig) => {
  const resource = resourceFromAttributes({
    'service.name': config.serviceName,
    'service.version': config.serviceVersion,
    'deployment.environment.name': config.environment,
    'service.instance.id': Bun.randomUUIDv7(),
    'service.role': config.role,
  });
  const exporters = {
    logs: createFetchExporter({
      ...signalExportOptions('logs', config.endpoint, config.headers),
      signal: 'logs',
      serialize: ProtobufLogsSerializer.serializeRequest,
    }),
    traces: createFetchExporter({
      ...signalExportOptions('traces', config.endpoint, config.headers),
      signal: 'traces',
      serialize: ProtobufTraceSerializer.serializeRequest,
    }),
    metrics: createFetchExporter({
      ...signalExportOptions('metrics', config.endpoint, config.headers),
      signal: 'metrics',
      serialize: ProtobufMetricsSerializer.serializeRequest,
    }),
  };
  const tracer = new TracerProvider({
    resource,
    sampler: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(config.sampleRatio) }),
    spanLimits: { attributeValueLengthLimit: 4096, attributeCountLimit: 64 },
    spanProcessors: [
      new BatchSpanProcessor({
        exporter: exporters.traces,
        maxQueueSize: 2048,
        maxExportBatchSize: 32,
      }),
    ],
  });
  const meter = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: {
          ...exporters.metrics,
          selectAggregationTemporality: () => AggregationTemporality.DELTA,
        },
        exportIntervalMillis: 30_000,
        exportTimeoutMillis: 10_000,
      }),
    ],
  });
  const logger = new LoggerProvider({
    resource,
    processors: [
      new BatchLogRecordProcessor({
        exporter: exporters.logs,
        maxQueueSize: 2048,
        maxExportBatchSize: 32,
      }),
    ],
  });
  const contextManager = new AsyncLocalStorageContextManager().enable();
  context.setGlobalContextManager(contextManager);
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(tracer);
  metrics.setGlobalMeterProvider(meter);
  logs.setGlobalLoggerProvider(logger);
  const severity = {
    trace: SeverityNumber.TRACE,
    debug: SeverityNumber.DEBUG,
    info: SeverityNumber.INFO,
    success: SeverityNumber.INFO,
    box: SeverityNumber.INFO,
    warn: SeverityNumber.WARN,
    error: SeverityNumber.ERROR,
    fatal: SeverityNumber.FATAL,
  };
  const stopLogs = observeLogRecords((record) =>
    logger.getLogger('template').emit({
      body: record.message,
      timestamp: record.timestamp,
      severityText: record.level,
      severityNumber: severity[record.level],
      context: context.active(),
      attributes: mapValues(record.fields, (value) =>
        typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          ? value
          : stringifyLogValue(value),
      ),
    }),
  );
  const runtime = meter.getMeter('template.runtime');
  runtime
    .createObservableGauge('process.memory.usage', { unit: 'By' })
    .addCallback((result) => result.observe(process.memoryUsage().rss));
  runtime
    .createObservableGauge('process.runtime.heap.usage', { unit: 'By' })
    .addCallback((result) => result.observe(process.memoryUsage().heapUsed));
  runtime.createObservableCounter('process.cpu.time', { unit: 's' }).addCallback((result) => {
    const cpu = process.cpuUsage();
    result.observe(cpu.user / 1_000_000, { 'cpu.mode': 'user' });
    result.observe(cpu.system / 1_000_000, { 'cpu.mode': 'system' });
  });
  return {
    async forceFlush() {
      const failedBefore = mapValues(exporters, (exporter) => exporter.failedExportCount());
      await Promise.allSettled([logger.forceFlush(), tracer.forceFlush(), meter.forceFlush()]);
      const refused = Object.entries(failedBefore)
        .filter(
          ([signal, count]) =>
            exporters[signal as keyof typeof exporters].failedExportCount() > count,
        )
        .map(([signal]) => signal);
      if (refused.length) throw new Error(`Telemetry export failed for ${refused.join(', ')}`);
    },
    async shutdown() {
      stopLogs();
      await Promise.allSettled([tracer.shutdown(), meter.shutdown(), logger.shutdown()]);
      context.disable();
      propagation.disable();
      trace.disable();
      metrics.disable();
      logs.disable();
      contextManager.disable();
      instance = undefined;
    },
  };
};
export const initializeTelemetry = (config: TelemetryConfig) => {
  instance ??= startTelemetry(config);
  return instance;
};
