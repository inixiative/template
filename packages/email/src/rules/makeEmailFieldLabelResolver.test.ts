/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { composeNarrowed, type Decoration, lensScopeSurface } from '@inixiative/rules-builder';
import { lensFor } from '@template/db/lens';
import {
  defaultEmailLens,
  emailLens,
  emailSurface,
  lensFromFieldTypes,
} from '@template/email/rules/emailLens';
import { makeEmailFieldLabelResolver } from '@template/email/rules/makeEmailFieldLabelResolver';

describe('makeEmailFieldLabelResolver', () => {
  it('resolves decorated labels.paths and labels.models through describeFieldPath without double-prefixing compacted spans', () => {
    const lens = composeNarrowed(
      emailSurface(
        emailLens({
          data: {
            parent: lensFor('Space'),
            root: {
              picks: ['name'],
              relations: {
                organization: { picks: ['name'] },
              },
            },
          },
        }),
      ),
    );
    const decoration: Decoration = {
      facets: [],
      labels: {
        paths: {
          'recipient.organizationUsers.organization.name': { label: 'Team title' },
          'data.organization.name': { label: 'Org title' },
        },
        models: { 'OrganizationUser.role': { label: 'Membership role' } },
      },
    };
    const labels = makeEmailFieldLabelResolver(lens, decoration);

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
    expect(labels('data.organization.name')).toEqual({
      label: 'Org title',
      ownLabel: 'Org title',
      group: 'Data',
    });
  });

  it('humanizes undecorated fields, declared EmailData fields, and system tokens in plain words', () => {
    const lens = composeNarrowed(
      emailSurface(
        emailLens({
          data: lensFromFieldTypes({ invoiceNumber: 'String' }),
        }),
      ),
    );
    const labels = makeEmailFieldLabelResolver(lens);

    for (const { path, field } of lensScopeSurface(lens).values) {
      const resolved = labels(path);
      expect(resolved?.label).toBeDefined();
      expect(resolved?.label).not.toContain('_');
      if (field !== field.toLowerCase()) {
        expect(resolved?.label).not.toBe(field);
      }
    }

    expect(labels('data.invoiceNumber')).toEqual({
      label: 'Invoice number',
      ownLabel: 'Invoice number',
      group: 'Data',
    });
    expect(labels('system.platformName')).toEqual({
      label: 'Platform name',
      ownLabel: 'Platform name',
      group: 'Email',
    });
    expect(labels('system.webUrl')?.label).toBe('Web url');
    expect(labels('recipient.notAColumn')).toBeUndefined();
  });

  it('disambiguates relation-reached fields that share a name while keeping direct slot and loop-item fields bare', () => {
    const lens = composeNarrowed(
      emailSurface(
        emailLens({
          data: {
            parent: lensFor('Space'),
            root: {
              picks: ['name', 'slug'],
              relations: {
                organization: { picks: ['name', 'slug'] },
                spaceUsers: {
                  picks: ['id'],
                  relations: { user: { picks: ['id', 'name'] } },
                },
              },
            },
          },
        }),
      ),
    );
    const labels = makeEmailFieldLabelResolver(lens);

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
    // Inside the spaceUsers loop, direct item id stays bare while relation-reached user.id disambiguates.
    expect(labels('data.spaceUsers.id')).toEqual({
      label: 'Id',
      ownLabel: 'Id',
      group: 'Data',
    });
    expect(labels('data.spaceUsers.user.id')).toEqual({
      label: 'User id',
      ownLabel: 'Id',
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
    const labels = makeEmailFieldLabelResolver(lens);

    expect(labels('data.organization.slug')).toEqual({
      label: 'Slug',
      ownLabel: 'Slug',
      group: 'Data',
    });
    expect(
      makeEmailFieldLabelResolver(composeNarrowed(emailSurface(defaultEmailLens)))(
        'recipient.email',
      ),
    ).toEqual({
      label: 'Email',
      ownLabel: 'Email',
      group: 'Recipient',
    });
  });
});
