/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { describe, expect, it } from 'bun:test';
import {
  enumFilterSelectOptions,
  sourceFieldPath,
  sourceFilterSelectOptions,
} from '@template/ui/lib/listFilterOptions';
import { queryCapabilitiesFromOpenApi } from '@template/ui/lib/queryCapabilitiesFromOpenApi';

describe('listFilterOptions', () => {
  it('derives enum filter select options directly from the SDK OpenAPI capabilities', () => {
    const capabilities = queryCapabilitiesFromOpenApi('organizationReadManyCommunicationLogs');
    const channels = enumFilterSelectOptions(capabilities, 'channel', 'All channels');
    const statuses = enumFilterSelectOptions(capabilities, 'status', 'All statuses');

    expect(channels[0]).toEqual({ value: '', label: 'All channels' });
    expect(channels.map(({ value }) => value)).toContain('email');
    expect(channels.map(({ value }) => value)).toContain('sms');
    expect(statuses.map(({ value }) => value)).toContain('sent');
    expect(statuses.map(({ value }) => value)).toContain('failed');
  });

  it('joins SourceValues path + field mechanically onto OpenAPI searchableFields', () => {
    const capabilities = queryCapabilitiesFromOpenApi('organizationReadManyCommunicationLogs');
    const sources = [
      {
        path: 'CommunicationLog.emailTemplate',
        mapName: 'prisma',
        model: 'EmailTemplate',
        field: 'slug',
        label: 'name',
        options: [{ value: 'welcome', label: 'Welcome' }],
      },
      {
        path: 'CommunicationLog.componentVersions.emailComponent',
        mapName: 'prisma',
        model: 'EmailComponent',
        field: 'slug',
        options: [{ value: 'brand-footer' }],
      },
    ];

    for (const source of sources) {
      expect(capabilities.searchableFields).toContain(sourceFieldPath(source));
    }

    expect(sourceFilterSelectOptions(sources, 'emailTemplate.slug', 'All templates')).toEqual([
      { value: '', label: 'All templates' },
      { value: 'welcome', label: 'Welcome' },
    ]);
    expect(
      sourceFilterSelectOptions(sources, 'componentVersions.emailComponent.slug', 'All components'),
    ).toEqual([
      { value: '', label: 'All components' },
      { value: 'brand-footer', label: 'brand-footer' },
    ]);
  });

  it('deduplicates repeated source option values', () => {
    const sources = [
      {
        path: 'CommunicationLog.emailTemplate',
        mapName: 'prisma',
        model: 'EmailTemplate',
        field: 'slug',
        label: 'name',
        options: [
          { value: 'welcome', label: 'Welcome', groups: ['org'] },
          { value: 'welcome', label: 'Welcome (default)', groups: ['default'] },
        ],
      },
    ];

    expect(sourceFilterSelectOptions(sources, 'emailTemplate.slug')).toEqual([
      { value: 'welcome', label: 'Welcome' },
    ]);
  });
});
