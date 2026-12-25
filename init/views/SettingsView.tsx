import { Box, Text, useInput } from 'ink';
import SelectInput from 'ink-select-input';
import type React from 'react';
import { useMemo, useState } from 'react';
import {
  BACKEND_PROVIDERS,
  DATABASE_PROVIDERS,
  EMAIL_PROVIDERS,
  FRONTEND_PROVIDERS,
  type ProviderOption,
  REDIS_PROVIDERS,
} from '../providers';
import { checkProviderPrereq } from '../utils/checkPrerequisites';
import { useConfig } from '../utils/configState';
import {
  type BackendProvider,
  type DatabaseProvider,
  type EmailProvider,
  type FrontendProvider,
  fetchProjectConfig,
  type ProjectConfig,
  type RedisProvider,
  writeProjectConfig,
} from '../utils/fetchProjectConfig';

// Map provider value → CLI key. Used by SettingsView to lazy-check that
// the relevant CLI is installed + authenticated before allowing a switch.
// Values not in this map require no extra CLI (e.g. switching frontend to
// 'vercel' is fine because vercel CLI was either checked in Prerequisites
// or the user can install on demand).
const PROVIDER_CLI: Record<string, 'railway' | 'pscale' | 'vercel' | 'wrangler' | null> = {
  // frontend
  vercel: 'vercel',
  'cloudflare-pages': 'wrangler',
  netlify: null,
  // database
  planetscale: 'pscale',
  'railway-postgres': 'railway',
  neon: null,
  supabase: null,
  // backend
  railway: 'railway',
  fly: null,
  render: null,
  // redis (railway+upstash share with backend → null because no separate CLI auth needed)
  upstash: null,
  // email — none have CLI prereqs at switch time
  resend: null,
  postmark: null,
  ses: null,
  none: null,
};

type SettingsViewProps = {
  onComplete: () => void;
  onCancel: () => void;
};

type Screen =
  | { kind: 'menu' }
  | { kind: 'staging' }
  | { kind: 'app-web' }
  | { kind: 'app-admin' }
  | { kind: 'app-superadmin' }
  | { kind: 'frontend' }
  | { kind: 'database' }
  | { kind: 'backend' }
  | { kind: 'redis' }
  | { kind: 'email' };

const frontendAppKeyOf = (screen: Screen): 'web' | 'admin' | 'superadmin' | null => {
  if (screen.kind === 'app-web') return 'web';
  if (screen.kind === 'app-admin') return 'admin';
  if (screen.kind === 'app-superadmin') return 'superadmin';
  return null;
};

const formatLabel = <T extends string>(opt: ProviderOption<T>) => {
  const tag = opt.implemented ? '' : ' (coming soon)';
  return opt.note ? `${opt.label}${tag} — ${opt.note}` : `${opt.label}${tag}`;
};

const renderProviderRow = <T extends string>(
  label: string,
  options: ProviderOption<T>[],
  current: T,
) => {
  const opt = options.find((o) => o.value === current);
  const status = opt?.implemented ? '' : ' (coming soon)';
  return `${label.padEnd(16)} ${opt?.label ?? current}${status}`;
};

export const SettingsView: React.FC<SettingsViewProps> = ({ onComplete, onCancel }) => {
  const { config, syncConfig } = useConfig();
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const [warning, setWarning] = useState<string | null>(null);

  useInput((_input, key) => {
    if (key.escape) {
      if (screen.kind === 'menu') onCancel();
      else setScreen({ kind: 'menu' });
    }
  });

  // Hooks must be called unconditionally — keep useMemo above any early returns.
  const providerScreen = useMemo(() => {
    if (screen.kind === 'frontend')
      return { title: 'Frontend host', options: FRONTEND_PROVIDERS, kind: 'frontend' as const };
    if (screen.kind === 'database')
      return { title: 'Database', options: DATABASE_PROVIDERS, kind: 'database' as const };
    if (screen.kind === 'backend')
      return { title: 'Backend host', options: BACKEND_PROVIDERS, kind: 'backend' as const };
    if (screen.kind === 'redis')
      return { title: 'Redis', options: REDIS_PROVIDERS, kind: 'redis' as const };
    if (screen.kind === 'email')
      return { title: 'Email provider', options: EMAIL_PROVIDERS, kind: 'email' as const };
    return null;
  }, [screen]);

  if (!config) {
    return (
      <Box padding={1}>
        <Text>Loading…</Text>
      </Box>
    );
  }

  const writeAndSync = async (mutator: (c: ProjectConfig) => void) => {
    const fresh = await fetchProjectConfig();
    mutator(fresh);
    await writeProjectConfig(fresh);
    await syncConfig();
  };

  const onPickProvider =
    <T extends string>(kind: keyof ProjectConfig['providers'], options: ProviderOption<T>[]) =>
    async (item: { value: T }) => {
      const opt = options.find((o) => o.value === item.value);
      if (opt && !opt.implemented) {
        setWarning(`${opt.label} support is not implemented yet — keeping current selection.`);
        setScreen({ kind: 'menu' });
        return;
      }
      // Provider-aware lazy prereq check: only fires when picking a provider
      // that needs a CLI we haven't already pinned at startup. If the CLI is
      // missing or unauthenticated, surface the install/login command and
      // refuse the switch — better than silently letting the user select a
      // provider that'll blow up at setup time.
      const cliKey = PROVIDER_CLI[item.value as string];
      if (cliKey) {
        const result = await checkProviderPrereq(cliKey);
        if (!result.ok) {
          setWarning(`${opt?.label ?? item.value}: ${result.reason}\n  Fix: ${result.fixCommand}`);
          setScreen({ kind: 'menu' });
          return;
        }
      }
      setWarning(null);
      await writeAndSync((c) => {
        (c.providers[kind] as T) = item.value;
      });
      setScreen({ kind: 'menu' });
    };

  if (screen.kind === 'menu') {
    const onOff = (b: boolean) => (b ? 'enabled' : 'disabled');
    const items = [
      {
        label: `Staging environment: ${onOff(config.features.staging.enabled)}`,
        value: 'staging',
      },
      {
        label: `Frontend app — web: ${onOff(config.features.apps.web.enabled)}`,
        value: 'app-web',
      },
      {
        label: `Frontend app — admin: ${onOff(config.features.apps.admin.enabled)}`,
        value: 'app-admin',
      },
      {
        label: `Frontend app — superadmin: ${onOff(config.features.apps.superadmin.enabled)}`,
        value: 'app-superadmin',
      },
      {
        label: renderProviderRow('Frontend:', FRONTEND_PROVIDERS, config.providers.frontend),
        value: 'frontend',
      },
      {
        label: renderProviderRow('Database:', DATABASE_PROVIDERS, config.providers.database),
        value: 'database',
      },
      {
        label: renderProviderRow('Backend:', BACKEND_PROVIDERS, config.providers.backend),
        value: 'backend',
      },
      {
        label: renderProviderRow('Redis:', REDIS_PROVIDERS, config.providers.redis),
        value: 'redis',
      },
      {
        label: renderProviderRow('Email:', EMAIL_PROVIDERS, config.providers.email),
        value: 'email',
      },
      { label: 'Done — back to main menu', value: 'done' },
    ];
    return (
      <Box flexDirection="column" padding={1}>
        <Box marginBottom={1}>
          <Text bold underline>
            Settings
          </Text>
        </Box>
        <Box marginBottom={1}>
          <Text dimColor>
            Toggle features and pick providers. Choices marked "coming soon" can't be selected yet.
          </Text>
        </Box>
        {warning && (
          <Box marginBottom={1}>
            <Text color="yellow">⚠ {warning}</Text>
          </Box>
        )}
        <SelectInput
          items={items}
          onSelect={(item) => {
            if (item.value === 'done') return onComplete();
            setScreen({ kind: item.value as Screen['kind'] });
          }}
        />
        <Box marginTop={1}>
          <Text dimColor>Esc to go back.</Text>
        </Box>
      </Box>
    );
  }

  if (screen.kind === 'staging') {
    return (
      <Box flexDirection="column" padding={1}>
        <Box marginBottom={1}>
          <Text bold>Staging environment</Text>
        </Box>
        <Box marginBottom={1}>
          <Text dimColor>
            On = Railway provisions a staging env + services + Redis volume; Infisical creates
            Staging folders.
          </Text>
        </Box>
        <Box marginBottom={1}>
          <Text dimColor>
            Off = single production environment only. Recommended for solo / nonprofit projects.
          </Text>
        </Box>
        <SelectInput
          items={[
            { label: 'Enabled', value: 'enabled' },
            { label: 'Disabled', value: 'disabled' },
          ]}
          onSelect={async (item) => {
            await writeAndSync((c) => {
              c.features.staging.enabled = item.value === 'enabled';
            });
            setScreen({ kind: 'menu' });
          }}
        />
      </Box>
    );
  }

  // Frontend app toggles — web/admin/superadmin can each be turned off
  // independently. Disabled apps are skipped by Vercel/CF Pages setup.
  const appKey = frontendAppKeyOf(screen);
  if (appKey) {
    return (
      <Box flexDirection="column" padding={1}>
        <Box marginBottom={1}>
          <Text bold>Frontend app — {appKey}</Text>
        </Box>
        <Box marginBottom={1}>
          <Text dimColor>
            On = the {appKey} app is provisioned by the frontend provider (Vercel project, CF Pages
            project, etc.) and gets prod + staging env vars in Infisical.
          </Text>
        </Box>
        <Box marginBottom={1}>
          <Text dimColor>
            Off = no provisioning, no env vars. The app source stays in the repo so you can flip it
            back on later. Useful when you don't need that app in this project.
          </Text>
        </Box>
        <SelectInput
          items={[
            { label: 'Enabled', value: 'enabled' },
            { label: 'Disabled', value: 'disabled' },
          ]}
          onSelect={async (item) => {
            await writeAndSync((c) => {
              c.features.apps[appKey].enabled = item.value === 'enabled';
            });
            setScreen({ kind: 'menu' });
          }}
        />
      </Box>
    );
  }

  if (!providerScreen) return null;

  return (
    <Box flexDirection="column" padding={1}>
      <Box marginBottom={1}>
        <Text bold>{providerScreen.title}</Text>
      </Box>
      <SelectInput
        items={providerScreen.options.map((o) => ({ label: formatLabel(o), value: o.value }))}
        onSelect={onPickProvider(
          providerScreen.kind,
          providerScreen.options as ProviderOption<
            FrontendProvider | DatabaseProvider | BackendProvider | RedisProvider | EmailProvider
          >[],
        )}
      />
      <Box marginTop={1}>
        <Text dimColor>Esc to go back without changing.</Text>
      </Box>
    </Box>
  );
};
