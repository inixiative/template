/**
 * @atlas
 * @kind config
 * @partOf infrastructure:observability
 * @uses none
 */
import { parseOtlpHeaders } from '../../packages/shared/src/telemetry/config';

export const monitoringSignals = ['logs', 'traces', 'metrics'] as const;
export type MonitoringSignal = (typeof monitoringSignals)[number];
type MonitoringField = {
  name: string;
  label: string;
  env: string;
  secret?: true;
  optional?: true;
  initial?: string;
};
type MonitoringPreset = {
  label: string;
  fields: MonitoringField[];
  destination: (values: Record<string, string>) => {
    endpoint: string;
    headers: Record<MonitoringSignal, Record<string, string>>;
  };
};

const hostOnly = (value: string): string => {
  if (!/^[a-zA-Z0-9.-]+$/.test(value)) throw new Error('Enter the host alone, without https://');
  return value;
};

const sameForEverySignal = (headers: Record<string, string>) => ({
  logs: headers,
  traces: headers,
  metrics: headers,
});

export type MonitoringProvider = 'axiom' | 'betterStack' | 'grafanaCloud' | 'otlp';

export const monitoringPresets: Record<MonitoringProvider, MonitoringPreset> = {
  axiom: {
    label: 'Axiom',
    fields: [
      {
        name: 'domain',
        label: 'Axiom domain (your edge deployment, or api.axiom.co):',
        env: 'AXIOM_DOMAIN',
        initial: 'api.axiom.co',
      },
      { name: 'apiToken', label: 'Axiom API token:', env: 'AXIOM_API_TOKEN', secret: true },
      { name: 'logsDataset', label: 'Events dataset for logs:', env: 'AXIOM_LOGS_DATASET' },
      { name: 'tracesDataset', label: 'Events dataset for traces:', env: 'AXIOM_TRACES_DATASET' },
      { name: 'metricsDataset', label: 'Metrics dataset:', env: 'AXIOM_METRICS_DATASET' },
    ],
    destination: (values) => {
      const authorization = { Authorization: `Bearer ${values.apiToken}` };
      return {
        endpoint: `https://${hostOnly(values.domain)}`,
        headers: {
          logs: { ...authorization, 'X-Axiom-Dataset': values.logsDataset },
          traces: { ...authorization, 'X-Axiom-Dataset': values.tracesDataset },
          metrics: { ...authorization, 'X-Axiom-Metrics-Dataset': values.metricsDataset },
        },
      };
    },
  },
  betterStack: {
    label: 'Better Stack',
    fields: [
      {
        name: 'ingestingHost',
        label: 'Ingesting host of your OpenTelemetry source:',
        env: 'BETTER_STACK_INGESTING_HOST',
      },
      {
        name: 'sourceToken',
        label: 'Source token (not a management API token):',
        env: 'BETTER_STACK_SOURCE_TOKEN',
        secret: true,
      },
    ],
    destination: (values) => ({
      endpoint: `https://${hostOnly(values.ingestingHost)}`,
      headers: sameForEverySignal({ Authorization: `Bearer ${values.sourceToken}` }),
    }),
  },
  grafanaCloud: {
    label: 'Grafana Cloud',
    fields: [
      {
        name: 'otlpEndpoint',
        label: "OTLP endpoint from your stack's OpenTelemetry tile (ends in /otlp):",
        env: 'GRAFANA_CLOUD_OTLP_ENDPOINT',
      },
      { name: 'instanceId', label: 'Instance ID:', env: 'GRAFANA_CLOUD_INSTANCE_ID' },
      {
        name: 'accessToken',
        label: 'Access policy token:',
        env: 'GRAFANA_CLOUD_ACCESS_TOKEN',
        secret: true,
      },
    ],
    destination: (values) => ({
      endpoint: values.otlpEndpoint,
      headers: sameForEverySignal({
        Authorization: `Basic ${btoa(`${values.instanceId}:${values.accessToken}`)}`,
      }),
    }),
  },
  otlp: {
    label: 'Another OTLP destination',
    fields: [
      { name: 'endpoint', label: 'OTLP base URL:', env: 'OTEL_EXPORTER_OTLP_ENDPOINT' },
      {
        name: 'headers',
        label: 'OTLP headers as key=value pairs (blank for a local collector):',
        env: 'OTEL_EXPORTER_OTLP_HEADERS',
        secret: true,
        optional: true,
      },
    ],
    destination: (values) => ({
      endpoint: values.endpoint,
      headers: sameForEverySignal(parseOtlpHeaders(values.headers)),
    }),
  },
};
