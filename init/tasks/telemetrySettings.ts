/**
 * @atlas
 * @kind service
 * @partOf infrastructure:observability
 * @uses none
 */
import { parseOtlpHeaders, resolveOtlpEndpoint } from '../../packages/shared/src/telemetry/config';
import { type MonitoringProvider, monitoringPresets, monitoringSignals } from './monitoringPresets';

export type TelemetrySetupInput = {
  provider: MonitoringProvider | 'off';
  values?: Record<string, string>;
  browser?: boolean;
  sampleRatio?: string;
};

const otlpHeaders = (headers: Record<string, string>): string => {
  const value = Object.entries(headers)
    .map(([name, headerValue]) => `${name}=${encodeURIComponent(headerValue)}`)
    .join(',');
  parseOtlpHeaders(value);
  return value;
};

const destinationSettings = (input: TelemetrySetupInput): Record<string, string> => {
  if (input.provider === 'off')
    return Object.fromEntries(
      ['', '_LOGS', '_TRACES', '_METRICS'].flatMap((signal) => [
        [`OTEL_EXPORTER_OTLP${signal}_ENDPOINT`, ''],
        [`OTEL_EXPORTER_OTLP${signal}_HEADERS`, ''],
      ]),
    );
  const preset = monitoringPresets[input.provider];
  const values = Object.fromEntries(
    preset.fields.map((field) => {
      const value = input.values?.[field.name]?.trim() ?? '';
      if (!value && !field.optional) throw new Error(`${preset.label} needs ${field.env}`);
      return [field.name, value];
    }),
  );
  const { endpoint, headers } = preset.destination(values);
  return {
    OTEL_EXPORTER_OTLP_ENDPOINT: endpoint,
    OTEL_EXPORTER_OTLP_HEADERS: '',
    ...Object.fromEntries(
      monitoringSignals.flatMap((signal) => [
        [
          `OTEL_EXPORTER_OTLP_${signal.toUpperCase()}_ENDPOINT`,
          resolveOtlpEndpoint(endpoint, signal),
        ],
        [`OTEL_EXPORTER_OTLP_${signal.toUpperCase()}_HEADERS`, otlpHeaders(headers[signal])],
      ]),
    ),
  };
};

export const telemetrySettings = (
  projectName: string,
  input: TelemetrySetupInput,
): { path: string; key: string; value: string }[] => {
  const enabled = input.provider !== 'off';
  const ratio = input.sampleRatio ?? '1';
  if (!ratio.trim() || !Number.isFinite(Number(ratio)) || Number(ratio) < 0 || Number(ratio) > 1)
    throw new Error('Sample ratio must be between 0 and 1');
  const browser = enabled && input.browser === true;
  const api: Record<string, string> = {
    OTEL_ENABLED: String(enabled),
    OTEL_BROWSER_ENABLED: String(browser),
    ...destinationSettings(input),
    OTEL_SERVICE_NAME: projectName,
    OTEL_TRACES_SAMPLER_ARG: ratio,
  };
  return [
    ...Object.entries(api).map(([key, value]) => ({ path: '/api', key, value })),
    ...['web', 'admin', 'superadmin'].flatMap((app) => [
      { path: `/${app}`, key: 'VITE_OTEL_ENABLED', value: String(browser) },
      { path: `/${app}`, key: 'VITE_OTEL_SAMPLE_RATIO', value: ratio },
    ]),
  ];
};
