/**
 * @atlas
 * @kind test
 * @partOf infrastructure:observability
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { parseOtlpHeaders } from '../../packages/shared/src/telemetry/config';
import { type TelemetrySetupInput, telemetrySettings } from './telemetrySettings';

const apiSettings = (input: TelemetrySetupInput) =>
  Object.fromEntries(
    telemetrySettings('kingdom', input)
      .filter((setting) => setting.path === '/api')
      .map((setting) => [setting.key, setting.value]),
  );
const headersOf = (settings: Record<string, string>, signal: string) =>
  parseOtlpHeaders(settings[`OTEL_EXPORTER_OTLP_${signal}_HEADERS`]);

describe('monitoring init settings', () => {
  it('sends each Axiom signal to its own dataset with the header Axiom expects for it', () => {
    const settings = apiSettings({
      provider: 'axiom',
      values: {
        domain: 'api.axiom.co',
        apiToken: 'xaat-secret',
        logsDataset: 'kingdom-logs',
        tracesDataset: 'kingdom-traces',
        metricsDataset: 'kingdom-metrics',
      },
    });
    expect(settings.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT).toBe('https://api.axiom.co/v1/logs');
    expect(settings.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT).toBe('https://api.axiom.co/v1/traces');
    expect(settings.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT).toBe('https://api.axiom.co/v1/metrics');
    expect(headersOf(settings, 'LOGS')).toEqual({
      Authorization: 'Bearer xaat-secret',
      'X-Axiom-Dataset': 'kingdom-logs',
    });
    expect(headersOf(settings, 'TRACES')).toEqual({
      Authorization: 'Bearer xaat-secret',
      'X-Axiom-Dataset': 'kingdom-traces',
    });
    expect(headersOf(settings, 'METRICS')).toEqual({
      Authorization: 'Bearer xaat-secret',
      'X-Axiom-Metrics-Dataset': 'kingdom-metrics',
    });
    expect(settings.OTEL_EXPORTER_OTLP_HEADERS).toBe('');
  });

  it('sends every signal to one Better Stack source', () => {
    const settings = apiSettings({
      provider: 'betterStack',
      values: { ingestingHost: 's1.example.betterstackdata.com', sourceToken: 'bs-secret' },
    });
    for (const signal of ['LOGS', 'TRACES', 'METRICS']) {
      expect(settings[`OTEL_EXPORTER_OTLP_${signal}_ENDPOINT`]).toBe(
        `https://s1.example.betterstackdata.com/v1/${signal.toLowerCase()}`,
      );
      expect(headersOf(settings, signal)).toEqual({ Authorization: 'Bearer bs-secret' });
    }
  });

  it('keeps a Grafana Cloud Basic credential intact through the header format', () => {
    const settings = apiSettings({
      provider: 'grafanaCloud',
      values: {
        otlpEndpoint: 'https://otlp-gateway-prod-us-east-0.grafana.net/otlp/',
        instanceId: '1234',
        accessToken: 'glc_secret+/=',
      },
    });
    expect(settings.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT).toBe(
      'https://otlp-gateway-prod-us-east-0.grafana.net/otlp/v1/traces',
    );
    const [scheme, credential] = headersOf(settings, 'METRICS').Authorization!.split(' ');
    expect(scheme).toBe('Basic');
    expect(atob(credential!)).toBe('1234:glc_secret+/=');
  });

  it('passes the headers of another OTLP destination through, and none for a local collector', () => {
    const hosted = apiSettings({
      provider: 'otlp',
      values: { endpoint: ' https://collector.example.test:4318/otlp/ ', headers: 'api-key=abc' },
    });
    expect(hosted.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT).toBe(
      'https://collector.example.test:4318/otlp/v1/logs',
    );
    expect(headersOf(hosted, 'LOGS')).toEqual({ 'api-key': 'abc' });
    const local = apiSettings({ provider: 'otlp', values: { endpoint: 'http://localhost:4318' } });
    expect(local.OTEL_EXPORTER_OTLP_LOGS_HEADERS).toBe('');
  });

  it('keeps credentials in the API secret path and turns browser capture on where asked', () => {
    const settings = telemetrySettings('kingdom', {
      provider: 'betterStack',
      values: { ingestingHost: 's1.example.betterstackdata.com', sourceToken: 'bs-secret' },
      browser: true,
    });
    expect(
      settings
        .filter((setting) => setting.path !== '/api')
        .every((setting) => !/secret/.test(setting.value)),
    ).toBe(true);
    expect(settings).toContainEqual({
      path: '/superadmin',
      key: 'VITE_OTEL_ENABLED',
      value: 'true',
    });
    expect(settings).toHaveLength(18);
  });

  it('disabling clears all destinations and credentials and disables browser capture', () => {
    const settings = telemetrySettings('kingdom', { provider: 'off' });
    expect(
      settings
        .filter((setting) => /ENDPOINT|HEADERS/.test(setting.key))
        .every((setting) => setting.value === ''),
    ).toBe(true);
    expect(
      settings
        .filter((setting) => /ENABLED/.test(setting.key))
        .every((setting) => setting.value === 'false'),
    ).toBe(true);
    expect(settings).toHaveLength(18);
  });

  it('rejects missing values, invalid URLs, headers and sample ratios before writing secrets', () => {
    expect(() =>
      telemetrySettings('kingdom', { provider: 'axiom', values: { apiToken: 'token' } }),
    ).toThrow('Axiom needs AXIOM_DOMAIN');
    expect(() =>
      telemetrySettings('kingdom', {
        provider: 'betterStack',
        values: { ingestingHost: 'https://s1.example.betterstackdata.com', sourceToken: 'token' },
      }),
    ).toThrow('Enter the host alone');
    expect(() =>
      telemetrySettings('kingdom', {
        provider: 'otlp',
        values: { endpoint: 'https://user:secret@host' },
      }),
    ).toThrow();
    expect(() =>
      telemetrySettings('kingdom', {
        provider: 'otlp',
        values: { endpoint: 'https://host', headers: 'invalid' },
      }),
    ).toThrow();
    expect(() =>
      telemetrySettings('kingdom', {
        provider: 'otlp',
        values: { endpoint: 'https://host' },
        sampleRatio: '2',
      }),
    ).toThrow();
  });
});
