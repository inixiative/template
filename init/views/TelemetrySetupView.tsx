/**
 * @atlas
 * @kind component
 * @partOf infrastructure:observability
 * @uses none
 */
import { Box, Text, useInput } from 'ink';
import SelectInput from 'ink-select-input';
import TextInput from 'ink-text-input';
import { useState } from 'react';
import { monitoringPresets } from '../tasks/monitoringPresets';
import type { TelemetrySetupInput } from '../tasks/telemetrySettings';
import { setupTelemetry } from '../tasks/telemetrySetup';
import { useConfig } from '../utils/configState';
import { errorMessage } from '../utils/errorMessage';
import { prompt } from '../utils/prompts';

export const TelemetrySetupView = ({
  onComplete,
  onCancel,
}: {
  onComplete: () => void;
  onCancel: () => void;
}) => {
  const { syncConfig } = useConfig();
  const [input, setInput] = useState<TelemetrySetupInput>({ provider: 'off' });
  const [step, setStep] = useState<'provider' | number | 'browser' | 'sampleRatio' | 'done'>(
    'provider',
  );
  const [value, setValue] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  useInput((_input, key) => {
    if (key.escape && !running) onCancel();
  });
  const fields = input.provider === 'off' ? [] : monitoringPresets[input.provider].fields;
  const run = async (settings: TelemetrySetupInput) => {
    setRunning(true);
    setError('');
    try {
      await setupTelemetry(settings, setStatus);
      await syncConfig();
      setStep('done');
    } catch (cause) {
      setError(errorMessage(cause, 'Monitoring setup failed'));
      setStep('provider');
    } finally {
      setRunning(false);
    }
  };
  const submit = (text: string) => {
    if (step === 'sampleRatio') {
      void run({ ...input, sampleRatio: text });
      return;
    }
    if (typeof step !== 'number') return;
    setInput({ ...input, values: { ...input.values, [fields[step]!.name]: text } });
    const next = fields[step + 1];
    setValue(next?.initial ?? '');
    setStep(next ? step + 1 : 'browser');
  };
  const currentStepView = () => {
    if (running) return <Text>Storing {status}</Text>;
    if (step === 'provider')
      return (
        <SelectInput
          items={[
            ...Object.entries(monitoringPresets).map(([provider, preset]) => ({
              label: preset.label,
              value: provider as TelemetrySetupInput['provider'],
            })),
            { label: 'Disable exports (keep local/console logging)', value: 'off' as const },
          ]}
          onSelect={({ value: provider }) => {
            const settings = { provider };
            setInput(settings);
            if (provider === 'off') void run(settings);
            else {
              setStep(0);
              setValue(monitoringPresets[provider].fields[0]?.initial ?? '');
            }
          }}
        />
      );
    if (step === 'browser')
      return (
        <SelectInput
          items={[
            { label: 'Enable browser errors and request traces', value: true },
            { label: 'Server telemetry only', value: false },
          ]}
          onSelect={({ value: browser }) => {
            setInput({ ...input, browser });
            setStep('sampleRatio');
            setValue('1');
          }}
        />
      );
    if (step === 'done')
      return (
        <SelectInput
          items={[{ label: 'Settings stored — return to menu', value: 'done' }]}
          onSelect={onComplete}
        />
      );
    const field = typeof step === 'number' ? fields[step] : undefined;
    return (
      <Box flexDirection="column">
        <Text>{field?.label ?? 'Trace sample ratio, 0–1 (1 captures all):'}</Text>
        <TextInput
          value={value}
          onChange={setValue}
          onSubmit={submit}
          mask={field?.secret ? '*' : undefined}
        />
      </Box>
    );
  };
  return (
    <Box flexDirection="column" padding={1}>
      <Text bold>Monitoring — structured logs, traces, and metrics</Text>
      <Text>
        Stores settings in Infisical. Apply them through your normal deployment; browser settings
        require a rebuild.
      </Text>
      {error && <Text color="red">{error}</Text>}
      {currentStepView()}
      {!running && <Text dimColor>{prompt(['enter', 'cancel'])}</Text>}
    </Box>
  );
};
