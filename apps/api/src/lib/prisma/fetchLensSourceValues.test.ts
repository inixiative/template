import { afterEach, describe, expect, it } from 'bun:test';
import { type LensNarrowing, Operator } from '@inixiative/json-rules';
import { db } from '@template/db';
import { lensFor } from '@template/db/lens';
import {
  cleanupTouchedTables,
  createEmailTemplate,
  createOrganization,
  createUser,
} from '@template/db/test';
import { createPermissions } from '@template/permissions/client';
import type { Context } from 'hono';
import { installPermissionsFor } from '#/lib/permissions/userPermissions';
import { fetchLensSourceValues } from '#/lib/prisma/fetchLensSourceValues';
import type { AppEnv } from '#/types/appEnv';

const makeContext = (permix = createPermissions()): Context<AppEnv> =>
  ({
    get: (key: string) => {
      if (key === 'permix') return permix;
      return undefined;
    },
  }) as unknown as Context<AppEnv>;

const REQUIRED_BIND_LENS: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  mapDefaults: {
    prisma: {
      models: {
        EmailTemplate: {
          sources: {
            slug: {
              label: 'name',
              where: { field: 'organizationId', operator: Operator.equals, bind: 'organizationId' },
            },
          },
        },
      },
    },
  },
  root: {
    picks: ['channel'],
    relations: {
      emailTemplate: {
        picks: ['slug', 'name'],
        sources: { slug: { from: 'mapDefaults' } },
      },
    },
  },
};

const OPTIONAL_BIND_LENS: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  mapDefaults: {
    prisma: {
      models: {
        EmailTemplate: {
          sources: {
            slug: {
              label: 'name',
              where: {
                field: 'organizationId',
                operator: Operator.equals,
                bind: 'organizationId',
                bindOptional: true,
              },
            },
          },
        },
      },
    },
  },
  root: {
    picks: ['channel'],
    relations: {
      emailTemplate: {
        picks: ['slug', 'name'],
        sources: { slug: { from: 'mapDefaults' } },
      },
    },
  },
};

describe('fetchLensSourceValues', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('throws 500 when a required lens binding is omitted', async () => {
    await expect(fetchLensSourceValues(makeContext(), REQUIRED_BIND_LENS)).rejects.toMatchObject({
      status: 500,
    });
  });

  it('binds bindOptional tokens to null when no bindings are passed', async () => {
    const { entity: superadmin } = await createUser({ platformRole: 'superadmin' });
    const { entity: org } = await createOrganization();
    await createEmailTemplate({
      ownerModel: 'Organization',
      organizationId: org.id,
      slug: 'org-only',
      name: 'Org Only',
    });

    const permix = createPermissions();
    await installPermissionsFor(permix, {
      user: superadmin,
      token: null,
      organizationUsers: [],
      spaceUsers: [],
    });

    const result = await fetchLensSourceValues(makeContext(permix), OPTIONAL_BIND_LENS);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      path: 'CommunicationLog.emailTemplate',
      model: 'EmailTemplate',
      field: 'slug',
      options: [],
    });
  });

  it('returns SourceValues scoped to the bound owner', async () => {
    const { entity: superadmin } = await createUser({ platformRole: 'superadmin' });
    const { entity: org } = await createOrganization();
    await createEmailTemplate({
      ownerModel: 'Organization',
      organizationId: org.id,
      slug: 'welcome',
      name: 'Welcome',
    });

    const permix = createPermissions();
    await installPermissionsFor(permix, {
      user: superadmin,
      token: null,
      organizationUsers: [],
      spaceUsers: [],
    });

    const result = await fetchLensSourceValues(makeContext(permix), REQUIRED_BIND_LENS, {
      bindings: { organizationId: org.id },
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      path: 'CommunicationLog.emailTemplate',
      model: 'EmailTemplate',
      field: 'slug',
      options: [{ value: 'welcome', label: 'Welcome' }],
    });
  });
});
