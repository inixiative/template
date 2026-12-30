/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { describe, expect, it } from 'bun:test';
import {
  enumFilterSelectOptions,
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

    const inquiryCaps = queryCapabilitiesFromOpenApi('meReceivedManyInquiries');
    const types = enumFilterSelectOptions(inquiryCaps, 'type', 'All types', {
      createSpace: 'Space Request',
    });
    expect(types.find(({ value }) => value === 'createSpace')).toEqual({
      value: 'createSpace',
      label: 'Space Request',
    });
    expect(types.find(({ value }) => value === 'updateSpace')).toEqual({
      value: 'updateSpace',
      label: 'Update Space',
    });
  });

  it('matches SourceValues entries onto searchable filter fields and deduplicates option values', () => {
    const capabilities = queryCapabilitiesFromOpenApi('organizationReadManyCommunicationLogs');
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
      {
        path: 'CommunicationLog.componentVersions.emailComponent',
        mapName: 'prisma',
        model: 'EmailComponent',
        field: 'slug',
        options: [{ value: 'brand-footer' }],
      },
    ];

    expect(capabilities.searchableFields).toContain('emailTemplate.slug');
    expect(capabilities.searchableFields).toContain('componentVersions.emailComponent.slug');

    expect(sourceFilterSelectOptions(sources, 'emailTemplate.slug', 'All templates')).toEqual([
      { value: '', label: 'All templates' },
      { value: 'welcome', label: 'Welcome' },
    ]);
    expect(
      sourceFilterSelectOptions(
        sources,
        'componentVersions.some.emailComponent.slug',
        'All components',
      ),
    ).toEqual([
      { value: '', label: 'All components' },
      { value: 'brand-footer', label: 'brand-footer' },
    ]);
  });
});
