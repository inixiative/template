import { infisicalOperations } from '@inixiative/infra';
import { Box, Text, useInput } from 'ink';
import Spinner from 'ink-spinner';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { infisicalClient } from '../api/infisicalClient';
import { type Organization, OrgSelector } from '../components/OrgSelector';
import { StepProgress } from '../components/StepProgress';
import { setupInfisical } from '../tasks/infisicalSetup';
import { infisicalProgressSummaries } from '../tasks/infisicalSteps';
import { updateConfigField } from '../utils/configHelpers';
import { useConfig } from '../utils/configState';
import { errorMessage } from '../utils/errorMessage';
import type { ProjectConfig } from '../utils/fetchProjectConfig';
import { clearError, clearProgress } from '../utils/progressTracking';
import { prompt } from '../utils/prompts';

type ViewState = 'status' | 'org-select';
type SetupState = 'new' | 'stale' | 'incomplete' | 'complete';

type InfisicalSetupViewProps = {
  onComplete: () => void;
  onCancel: () => void;
};

const detectSetupState = (config: ProjectConfig): SetupState => {
  const { progress, configProjectName, projectId: _projectId } = config.infisical;
  const currentProjectName = config.project.name;

  // Stale if project name changed
  if (configProjectName && configProjectName !== currentProjectName) {
    return 'stale';
  }

  // New if no progress
  const hasAnyProgress = Object.values(progress).some((v) => v === true);
  if (!hasAnyProgress) {
    return 'new';
  }

  // Complete if all steps done
  const allSteps = Object.values(progress);
  if (allSteps.every((v) => v === true)) {
    return 'complete';
  }

  // Incomplete otherwise
  return 'incomplete';
};

export const InfisicalSetupView: React.FC<InfisicalSetupViewProps> = ({ onComplete, onCancel }) => {
  const { config, syncConfig } = useConfig();
  const [viewState, setViewState] = useState<ViewState>('status');
  const [running, setRunning] = useState(false);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgsLoaded, setOrgsLoaded] = useState(false);

  // Derive setup state from config (no delay)
  const setupState = useMemo(() => (config ? detectSetupState(config) : 'new'), [config]);

  // Load organizations
  useEffect(() => {
    const init = async () => {
      const orgs = await infisicalOperations['organizations.list'](infisicalClient, {});
      setOrganizations(orgs);
      setOrgsLoaded(true);
    };

    init();
  }, []);

  // Handle keyboard input on status page
  useInput((input, key) => {
    if (viewState !== 'status' || running) return;

    if (key.escape) {
      onCancel();
    } else if (key.return) {
      // Enter: Complete, Continue, or Run setup
      if (setupState === 'complete') {
        onComplete();
      } else if (orgsLoaded) {
        handleAction(setupState === 'incomplete' ? 'continue' : 'run');
      }
    } else if (input.toLowerCase() === 'r') {
      if (orgsLoaded) handleAction('restart');
    }
  });

  const handleAction = async (action: 'run' | 'continue' | 'restart') => {
    if (!config) return;

    if (action === 'restart') {
      // Clear progress and config, go to org select
      await updateConfigField('infisical', 'projectId', '');
      await updateConfigField('infisical', 'organizationId', '');
      await updateConfigField('infisical', 'organizationSlug', '');
      await updateConfigField('infisical', 'projectSlug', '');
      await updateConfigField('infisical', 'configProjectName', '');
      await clearProgress('infisical');
      await clearError('infisical');

      // Refresh config (setupState will auto-update via useMemo)
      await syncConfig();

      // Go to org select (or run immediately if 1 org)
      if (organizations.length === 1) {
        await runSetup(organizations[0].id!);
      } else {
        setViewState('org-select');
      }
      return;
    }

    if (action === 'run' || action === 'continue') {
      // Clear any previous errors
      await clearError('infisical');
      await syncConfig();

      // Check if need org selection
      if (organizations.length === 1) {
        // Single org - run immediately
        await runSetup(organizations[0].id!);
      } else {
        // Multiple orgs - show selector
        setViewState('org-select');
      }
    }
  };

  const handleOrgSelect = async (orgId: string) => {
    if (!config) return;

    // Show loading immediately
    setRunning(true);

    // Clear if org changed
    const currentOrg = config.infisical.organizationId;
    if (currentOrg && currentOrg !== orgId) {
      console.log('Organization changed - clearing Infisical config');
      await updateConfigField('infisical', 'projectId', '');
      await updateConfigField('infisical', 'organizationId', '');
      await updateConfigField('infisical', 'organizationSlug', '');
      await updateConfigField('infisical', 'projectSlug', '');
      await updateConfigField('infisical', 'configProjectName', '');
      await clearProgress('infisical');
      await clearError('infisical');
    }

    // Change to status view and run setup
    setViewState('status');
    await runSetup(orgId);
  };

  const runSetup = async (orgId: string) => {
    setRunning(true);
    try {
      await setupInfisical(orgId, syncConfig); // Pass syncConfig for live updates

      // Refresh config to show completed progress (setupState will auto-update via useMemo)
      await syncConfig();
      setRunning(false);
    } catch (err) {
      const errorMsg = errorMessage(err, 'Setup failed');
      console.error('Setup error:', errorMsg);

      // Error is already persisted by setupInfisical, just refresh
      await syncConfig();
      setRunning(false);
    }
  };

  // Org selector view
  if (viewState === 'org-select') {
    return (
      <OrgSelector
        organizations={organizations}
        serviceName="Infisical"
        loading={running}
        onSelect={handleOrgSelect}
        onCancel={onCancel}
      />
    );
  }

  // Status page view
  if (!config) {
    return (
      <Box padding={1}>
        <Text>Loading configuration...</Text>
      </Box>
    );
  }

  // Guard: project name must be set first
  if (!config.project.name || config.project.name.trim().length === 0) {
    return (
      <Box flexDirection="column" padding={1}>
        <Text bold>Infisical Setup</Text>
        <Box marginTop={1}>
          <Text color="yellow">⚠ Project name is not set.</Text>
        </Box>
        <Text dimColor>Complete "1. Project Configuration" before running Infisical setup.</Text>
        <Box marginTop={1}>
          <Text dimColor>{prompt(['cancel'])}</Text>
        </Box>
      </Box>
    );
  }

  const progressItems = infisicalProgressSummaries(config).map(({ label, completed }) => ({
    label,
    completed,
  }));
  const error = config.infisical.error;

  return (
    <Box flexDirection="column" padding={1}>
      <Text bold>Infisical Setup</Text>

      {/* Progress List - Show ALL steps */}
      <Box marginTop={1}>
        <StepProgress items={progressItems} running={running} />
      </Box>

      {/* Error Display */}
      {error && (
        <Box marginTop={1}>
          <Text color="red">✗ Error: {error}</Text>
        </Box>
      )}

      {/* State Message */}
      {setupState === 'stale' && (
        <Box marginTop={1}>
          <Text color="yellow">⚠ Project name changed - config needs update</Text>
        </Box>
      )}

      {config && setupState === 'new' && !running && (
        <Box marginTop={1}>
          <Text dimColor>No Infisical project configured</Text>
        </Box>
      )}

      {/* Loading orgs indicator */}
      {!orgsLoaded && !running && (
        <Box marginTop={1}>
          <Text>
            <Spinner type="dots" /> Loading organizations...
          </Text>
        </Box>
      )}

      {/* Actions */}
      {!running && orgsLoaded && (
        <Box marginTop={1}>
          <Text dimColor>
            {setupState === 'new' || setupState === 'stale'
              ? prompt(['enter', 'cancel'])
              : setupState === 'incomplete'
                ? prompt(['enter', 'restart', 'cancel'])
                : prompt(['enter', 'restart'])}
          </Text>
        </Box>
      )}
    </Box>
  );
};
