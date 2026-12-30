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
import { fetchRouteLensSources } from '#/lib/prisma/fetchRouteLensSources';
import type { AppEnv } from '#/types/appEnv';

const makeContext = (sourcesLens?: LensNarrowing, permix = createPermissions()): Context<AppEnv> =>
  ({
    get: (key: string) => {
      if (key === 'routeArgs') return sourcesLens ? { sourcesLens } : {};
      if (key === 'permix') return permix;
      return undefined;
    },
  }) as unknown as Context<AppEnv>;

const REQUIRED_BIND_LENS: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  root: {
    picks: ['channel'],
    relations: {
      emailTemplate: {
        picks: ['slug', 'name'],
        sources: { slug: { label: 'name' } },
        where: { field: 'organizationId', operator: Operator.equals, bind: 'organizationId' },
      },
    },
  },
};

const OPTIONAL_BIND_LENS: LensNarrowing = {
  parent: lensFor('CommunicationLog'),
  root: {
    picks: ['channel'],
    relations: {
      emailTemplate: {
        picks: ['slug', 'name'],
        sources: { slug: { label: 'name' } },
        where: {
          field: 'organizationId',
          operator: Operator.equals,
          bind: 'organizationId',
          bindOptional: true,
        },
      },
    },
  },
};

describe('fetchRouteLensSources', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('throws 500 when routeArgs carries no sourcesLens', async () => {
    await expect(fetchRouteLensSources(makeContext())).rejects.toMatchObject({ status: 500 });
  });

  it('throws 500 when a required lens binding is omitted', async () => {
    await expect(fetchRouteLensSources(makeContext(REQUIRED_BIND_LENS))).rejects.toMatchObject({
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

    const sources = await fetchRouteLensSources(makeContext(OPTIONAL_BIND_LENS, permix));
    expect(sources).toHaveLength(1);
    expect(sources[0]?.options).toEqual([]);
  });
});
