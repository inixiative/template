/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { composeNarrowed, type Decoration, lensScopeSurface } from '@inixiative/rules-builder';
import { lensFor } from '@template/db/lens';
import { emailFieldLabels } from '@template/email/rules/emailFieldLabels';
import { defaultEmailLens, emailLens, emailSurface } from '@template/email/rules/emailLens';

describe('emailFieldLabels', () => {
  it('resolves decorated labels.paths and labels.models through describeFieldPath', () => {
    const lens = composeNarrowed(emailSurface(defaultEmailLens));
    const decoration: Decoration = {
      facets: [],
      labels: {
        paths: { 'recipient.organizationUsers.organization.name': { label: 'Team title' } },
        models: { 'OrganizationUser.role': { label: 'Membership role' } },
      },
    };
    const labels = emailFieldLabels(lens, decoration);

    expect(labels('recipient.organizationUsers.organization.name')).toEqual({
      label: 'Team title',
      ownLabel: 'Team title',
      group: 'Recipient',
    });
    expect(labels('recipient.organizationUsers.role')).toEqual({
      label: 'Membership role',
      ownLabel: 'Membership role',
      group: 'Recipient',
    });
  });

  it('humanizes undecorated fields and system tokens in plain words', () => {
    const lens = composeNarrowed(emailSurface(defaultEmailLens));
    const labels = emailFieldLabels(lens);

    for (const { path, field } of lensScopeSurface(lens).values) {
      const resolved = labels(path);
      expect(resolved?.label).toBeDefined();
      expect(resolved?.label).not.toContain('_');
      if (field !== field.toLowerCase()) {
        expect(resolved?.label).not.toBe(field);
      }
    }

    expect(labels('system.platformName')).toEqual({
      label: 'Platform name',
      ownLabel: 'Platform name',
      group: 'Email',
    });
    expect(labels('system.webUrl')?.label).toBe('Web url');
    expect(labels('recipient.notAColumn')).toBeUndefined();
  });

  it('disambiguates relation-reached fields that share a name while keeping direct slot fields bare', () => {
    const lens = composeNarrowed(
      emailSurface(
        emailLens({
          data: {
            parent: lensFor('Space'),
            root: {
              picks: ['name', 'slug'],
              relations: {
                organization: { picks: ['name', 'slug'] },
              },
            },
          },
        }),
      ),
    );
    const labels = emailFieldLabels(lens);

    expect(labels('recipient.name')).toEqual({
      label: 'Name',
      ownLabel: 'Name',
      group: 'Recipient',
    });
    expect(labels('data.name')).toEqual({
      label: 'Name',
      ownLabel: 'Name',
      group: 'Data',
    });
    expect(labels('data.organization.name')).toEqual({
      label: 'Organization name',
      ownLabel: 'Name',
      group: 'Data',
    });
    expect(labels('data.organization.slug')).toEqual({
      label: 'Organization slug',
      ownLabel: 'Slug',
      group: 'Data',
    });
  });

  it('keeps a relation-reached field bare when no other field in its scope clashes with it', () => {
    const lens = composeNarrowed(
      emailSurface(
        emailLens({
          data: {
            parent: lensFor('Space'),
            root: {
              picks: ['name'],
              relations: {
                organization: { picks: ['slug'] },
              },
            },
          },
        }),
      ),
    );
    const labels = emailFieldLabels(lens);

    expect(labels('data.organization.slug')).toEqual({
      label: 'Slug',
      ownLabel: 'Slug',
      group: 'Data',
    });
  });
});
